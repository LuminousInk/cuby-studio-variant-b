#!/usr/bin/env python3
"""Render one data-authored Cuby still and encode its delivery derivatives."""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from time import monotonic

if hasattr(os, 'sched_setaffinity') and 'CUBY_CYCLES_THREADS' in os.environ:
    cpus = sorted(os.sched_getaffinity(0))
    os.sched_setaffinity(0, cpus[:int(os.environ['CUBY_CYCLES_THREADS'])])

import bpy
import numpy as np
from PIL import Image, ImageFilter

from atmosphere import cloud_layer, ground_haze
from look import apply_materials, lighting, xyz
from site_dressing import Scans, dress_site, stage_interior
from sky_qa import clear_sky, mask_output, measure_sky

spec = importlib.util.spec_from_file_location('render_panoramas', Path(__file__).parents[1] / 'render-panoramas.py')
panoramas = importlib.util.module_from_spec(spec)
spec.loader.exec_module(panoramas)

SIZES = {2400: 80, 1200: 82, 720: 84}


def finish_compositor(scene, scratch, audit_sky):
    scene.view_layers[0].use_pass_z = audit_sky
    scene.render.compositor_device = 'CPU'
    graph = bpy.data.node_groups.new('Still finishing', 'CompositorNodeTree')
    scene.compositing_node_group = graph
    graph.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    nodes, links = graph.nodes, graph.links
    render = nodes.new('CompositorNodeRLayers')
    if audit_sky:
        mask_output(graph, render.outputs['Depth'], scratch)
    glare = nodes.new('CompositorNodeGlare')
    glare.inputs['Type'].default_value = 'Fog Glow'
    glare.inputs['Threshold'].default_value = 1.40
    glare.inputs['Strength'].default_value = 0.19
    glare.inputs['Saturation'].default_value = 0.86
    links.new(render.outputs['Image'], glare.inputs['Image'])
    links.new(glare.outputs['Image'], nodes.new('NodeGroupOutput').inputs['Image'])


def configure_camera(scene, pose):
    lens = bpy.data.cameras.new('Architectural lens')
    obj = bpy.data.objects.new('Still camera', lens)
    scene.collection.objects.link(obj)
    scene.camera = obj
    obj.location = xyz(pose['position'])
    delta = xyz(pose['target']) - obj.location
    horizontal = delta.copy()
    horizontal.z = 0
    obj.rotation_euler = horizontal.to_track_quat('-Z', 'Y').to_euler()
    lens.sensor_width = 36
    lens.lens = pose['lens']
    lens.shift_y = pose.get('shift', 0)
    lens.clip_end = 80_000
    lens.dof.use_dof = True
    lens.dof.focus_distance = pose.get('focus', delta.length)
    lens.dof.aperture_fstop = pose.get('fStop', 5.6)
    lens.dof.aperture_blades = 9


def finish_image(image):
    width, height = image.size
    pixels = np.asarray(image, dtype=np.float32)
    # Bloom only around the brightest areas. The AgX roll-off stays intact.
    peak = pixels.max(axis=2)
    highlights = np.clip((peak - 226) / 29, 0, 1)
    glow = Image.fromarray((pixels * highlights[..., None]).astype('uint8')).filter(ImageFilter.GaussianBlur(width * 0.008))
    pixels = pixels * 0.984 + 0.024 * np.asarray(glow, dtype=np.float32)
    x = np.linspace(-1, 1, width, dtype=np.float32)
    y = np.linspace(-1, 1, height, dtype=np.float32)
    corner = np.clip((x[None, :] ** 2 + y[:, None] ** 2 - 0.2) / 1.8, 0, 1)
    pixels *= (1 - 0.105 * corner ** 2)[..., None]
    grain = np.random.default_rng(111).normal(0, 0.54, (height, width)).astype(np.float32)
    pixels += grain[..., None]
    return Image.fromarray(np.clip(pixels, 0, 255).astype('uint8'))


def save_webp(image, target, quality, maximum=None):
    while True:
        image.save(target, 'WEBP', quality=quality, method=6)
        if maximum is None or target.stat().st_size <= maximum:
            return
        quality -= 3
        if quality < 32:
            raise ValueError(f'{target.name} does not fit within {maximum} bytes')


def save_portrait(frame, target):
    for quality in range(82, 77, -1):
        save_webp(frame, target, quality)
        if target.stat().st_size <= 170_000:
            return quality
    return None


def soften_portrait_edges(frame):
    # Keep the facade in focus and spend fewer bytes on the outer sky and foreground.
    height = np.linspace(0, 1, frame.height)
    alpha = np.clip(np.maximum(0.23 - height, height - 0.77) / 0.12, 0, 1)
    mask = Image.fromarray((alpha[:, None] * 255).astype('uint8')).resize(frame.size)
    return Image.composite(frame.filter(ImageFilter.GaussianBlur(3)), frame, mask)


def publish_frame(frame, output, shot_id, preview, portrait=False):
    output.mkdir(parents=True, exist_ok=True)
    delivery = {}
    with TemporaryDirectory(prefix='.webp-', dir=output) as scratch:
        stage = Path(scratch)
        if preview:
            save_webp(frame, stage / f'{shot_id}.webp', 88)
        elif portrait:
            hero = stage / f'{shot_id}.webp'
            quality = save_portrait(frame, hero)
            softened_edges = quality is None
            if softened_edges:
                quality = save_portrait(soften_portrait_edges(frame), hero)
            if quality is None:
                raise ValueError(f'{hero.name} exceeds 170,000 bytes at quality 78')
            delivery = {'quality': quality, 'bytes': hero.stat().st_size, 'softened_edges': softened_edges}
        else:
            for width, quality in SIZES.items():
                image = frame.resize((width, width * 9 // 16), Image.Resampling.LANCZOS)
                save_webp(image, stage / f'{shot_id}-{width}.webp', quality, 380_000 if width == 2400 else None)
        for derivative in stage.iterdir():
            derivative.replace(output / derivative.name)
    return delivery


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('export', type=Path)
    parser.add_argument('shot', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--plants', type=Path, required=True)
    parser.add_argument('--home')
    parser.add_argument('--metrics', type=Path)
    parser.add_argument('--spp', type=int, default=10)
    parser.add_argument('--threads', type=int, choices=range(1, 4), default=3)
    parser.add_argument('--width', type=int)
    parser.add_argument('--time-limit', type=float, default=0)
    parser.add_argument('--preview', action='store_true')
    parser.add_argument('--portrait', action='store_true', help='Render a 9:16 landing still with cloud sheets')
    args = parser.parse_args()
    if args.width is None:
        args.width = (360 if args.preview else 1080) if args.portrait else 2400
    if args.spp < 1 or args.width < 16 or args.width % (9 if args.portrait else 16) or args.time_limit < 0:
        parser.error('use positive spp, a width divisible by the aspect ratio numerator, and a nonnegative time limit')
    if args.portrait and not args.preview and args.width != 1080:
        parser.error('portrait landing output requires a width of 1080')
    shot = json.loads(args.shot.read_text())
    meta = json.loads(args.export.with_suffix('.json').read_text())
    pose = {**meta['poses'][shot['id']], **{key: value for key, value in shot['camera'].items()
            if key in {'target', 'lens', 'shift', 'focus', 'fStop'}}}
    start = monotonic()
    scene = panoramas.load_cycles(args.export.with_suffix('.glb'), args.spp, args.threads, args.time_limit)
    interior = shot['kind'] == 'interior'
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 6 if interior else 4
    scene.cycles.glossy_bounces = 3
    scene.cycles.transparent_max_bounces = 14
    scene.cycles.sample_clamp_indirect = shot.get('clampIndirect', 8)
    scene.cycles.sample_clamp_direct = shot.get('clampDirect', 0)
    scene.cycles.adaptive_min_samples = min(args.spp, 3)
    scene.cycles.use_light_tree = True
    scene.cycles.adaptive_threshold = 0.10
    is_desert = shot.get('ground', meta['ground']) in {'desert', 'gravel'}
    scans = Scans(scene, args.plants)
    print(f"Garden: {dress_site(scene, meta, args.home or args.export.stem.split('-material')[0], is_desert, scans)} linked instances", flush=True)
    if interior:
        print(f'Room staging: {stage_interior(scene, scans, pose)} tabletop details', flush=True)
    apply_materials(scene, is_desert, shot['light'])
    if args.portrait:
        shot.setdefault('skyTuning', {})['cloudSheets'] = True
    sun = lighting(scene, meta, shot)
    if not args.portrait:
        cloud_layer(scene, shot, sun)
    if shot.get('skyTuning', {}).get('groundHaze', True):
        ground_haze(scene, shot['light'])
    scene.cycles.volume_bounces = 1
    scene.cycles.volume_max_steps = 256
    configure_camera(scene, pose)
    if args.portrait:
        scene.camera.data.sensor_fit = 'VERTICAL'
        scene.camera.data.sensor_height = 36
    look = scene.view_settings
    look.look = 'AgX - Medium High Contrast'
    look.exposure = (2.45 if interior else {'golden': 1.32, 'day': 0.70, 'dusk': 1.55}[shot['light']]) + shot.get('ev', 0)
    look.use_white_balance = True
    look.white_balance_temperature = {'golden': 6250, 'day': 6550, 'dusk': 6800}[shot['light']]
    scene.render.resolution_x = args.width
    scene.render.resolution_y = args.width * 16 // 9 if args.portrait else args.width * 9 // 16
    scene.render.use_file_extension = False
    with TemporaryDirectory(prefix='cuby-still-') as scratch:
        scratch = Path(scratch)
        audit_sky = bool(args.metrics and not interior and not args.portrait)
        finish_compositor(scene, scratch, audit_sky)
        baseline = clear_sky(scene, scratch) if audit_sky else None
        started = monotonic()
        print(f'{shot["id"]}: setup {started - start:.1f}s, Cycles {args.width}×{scene.render.resolution_y}, {args.spp} spp, {args.threads} threads', flush=True)
        scene.render.filepath = str(scratch / 'frame.png')
        bpy.ops.render.render(write_still=True)
        with Image.open(scene.render.filepath) as raw:
            frame = finish_image(raw.convert('RGB'))
        summary = {}
        if audit_sky:
            summary = measure_sky(frame, baseline, next(scratch.glob('sky*.png')), scene.camera.data)
        summary.update(publish_frame(frame, args.output, shot['id'], args.preview, args.portrait))
        if args.metrics:
            summary.update(setup_seconds=round(started - start, 2),
                           render_encode_seconds=round(monotonic() - started, 2), width=args.width,
                           height=scene.render.resolution_y, samples_cap=args.spp, threads=args.threads,
                           time_limit_seconds=args.time_limit)
            args.metrics.parent.mkdir(parents=True, exist_ok=True)
            args.metrics.write_text(json.dumps(summary, indent=2) + '\n')
    print(f'{shot["id"]}: rendered and encoded in {monotonic() - started:.1f}s', flush=True)


if __name__ == '__main__':
    main()
