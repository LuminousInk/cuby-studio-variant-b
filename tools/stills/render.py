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

from look import apply_materials, lighting, scatter_groundcover, xyz

spec = importlib.util.spec_from_file_location('render_panoramas', Path(__file__).parents[1] / 'render-panoramas.py')
panoramas = importlib.util.module_from_spec(spec)
spec.loader.exec_module(panoramas)

SIZES = {2400: 80, 1200: 82, 720: 84}


def atmospheric_perspective(scene, dusk):
    """Variant A's depth-weighted aerial perspective, in scene-linear color."""
    layer = scene.view_layers[0]
    layer.use_pass_z = True
    scene.render.compositor_device = 'CPU'
    graph = bpy.data.node_groups.new('Aerial perspective', 'CompositorNodeTree')
    scene.compositing_node_group = graph
    graph.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    nodes, links = graph.nodes, graph.links
    render = nodes.new('CompositorNodeRLayers')
    haze = nodes.new('ShaderNodeMapRange')
    haze.interpolation_type = 'SMOOTHSTEP'
    for key, value in {'From Min': 26, 'From Max': 260, 'To Min': 0, 'To Max': 0.33 if dusk else 0.48}.items():
        haze.inputs[key].default_value = value
    links.new(render.outputs['Depth'], haze.inputs['Value'])
    surface = nodes.new('ShaderNodeMath')
    surface.operation = 'LESS_THAN'
    surface.inputs[1].default_value = 12000
    links.new(render.outputs['Depth'], surface.inputs[0])
    mask = nodes.new('ShaderNodeMath')
    mask.operation = 'MULTIPLY'
    links.new(haze.outputs[0], mask.inputs[0])
    links.new(surface.outputs[0], mask.inputs[1])
    mix = nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    weight, frame, air = (slot for slot in mix.inputs if slot.enabled)
    air.default_value = (0.10, 0.13, 0.19, 1) if dusk else (0.36, 0.46, 0.56, 1)
    links.new(mask.outputs[0], weight)
    links.new(render.outputs['Image'], frame)
    output = nodes.new('NodeGroupOutput')
    links.new(next(slot for slot in mix.outputs if slot.enabled), output.inputs['Image'])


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


def publish_frame(frame, output, shot_id, preview):
    output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix='.webp-', dir=output) as scratch:
        stage = Path(scratch)
        if preview:
            save_webp(frame, stage / f'{shot_id}.webp', 88)
        else:
            for width, quality in SIZES.items():
                image = frame.resize((width, width * 9 // 16), Image.Resampling.LANCZOS)
                save_webp(image, stage / f'{shot_id}-{width}.webp', quality, 380_000 if width == 2400 else None)
        for derivative in stage.iterdir():
            derivative.replace(output / derivative.name)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('export', type=Path)
    parser.add_argument('shot', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--spp', type=int, default=10)
    parser.add_argument('--threads', type=int, choices=range(1, 4), default=3)
    parser.add_argument('--width', type=int, default=2400)
    parser.add_argument('--time-limit', type=float, default=0)
    parser.add_argument('--preview', action='store_true')
    args = parser.parse_args()
    if args.spp < 1 or args.width < 16 or args.width % 16 or args.time_limit < 0:
        parser.error('positive spp, 16px width increments and nonnegative time limit required')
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
    scene.cycles.sample_clamp_indirect = 8
    scene.cycles.adaptive_min_samples = min(args.spp, 3)
    scene.cycles.adaptive_threshold = 0.12
    is_desert = shot.get('ground', meta['ground']) in {'desert', 'gravel'}
    apply_materials(scene, is_desert, shot['light'])
    lighting(scene, meta, shot)
    configure_camera(scene, pose)
    if not interior:
        print(f'Foreground planting: {scatter_groundcover(scene, pose, is_desert)} linked tufts', flush=True)
        atmospheric_perspective(scene, shot['light'] == 'dusk')
    look = scene.view_settings
    look.look = 'AgX - Medium Low Contrast'
    look.exposure = (2.9 if interior else {'golden': 0.55, 'day': 0.23, 'dusk': 0.68}[shot['light']]) + shot.get('ev', 0)
    look.use_white_balance = True
    look.white_balance_temperature = {'golden': 6250, 'day': 6550, 'dusk': 6800}[shot['light']]
    scene.render.resolution_x = args.width
    scene.render.resolution_y = args.width * 9 // 16
    scene.render.use_file_extension = False
    started = monotonic()
    print(f'{shot["id"]}: setup {started - start:.1f}s, Cycles {args.width}×{scene.render.resolution_y}, {args.spp} spp, {args.threads} threads', flush=True)
    with TemporaryDirectory(prefix='cuby-still-') as scratch:
        scene.render.filepath = str(Path(scratch) / 'frame.png')
        bpy.ops.render.render(write_still=True)
        with Image.open(scene.render.filepath) as raw:
            frame = finish_image(raw.convert('RGB'))
        publish_frame(frame, args.output, shot['id'], args.preview)
    print(f'{shot["id"]}: rendered and encoded in {monotonic() - started:.1f}s', flush=True)


if __name__ == '__main__':
    main()
