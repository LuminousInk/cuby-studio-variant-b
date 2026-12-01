#!/usr/bin/env python3
"""Render Cuby presentation scene exports in CPU Cycles (requires bpy and Pillow)."""
import argparse
import json
import math
from pathlib import Path
from tempfile import TemporaryDirectory
from time import monotonic

import bpy
from mathutils import Matrix, Vector
from PIL import Image


def blender_xyz(value):
    x, y, z = value
    return Vector((x, -z, y))


def load_cycles(model, samples, threads, time_limit):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.app.debug_value = 1
    try:
        bpy.ops.import_scene.gltf(filepath=str(model))
    finally:
        bpy.app.debug_value = 0
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = threads
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.view_settings.view_transform = 'AgX'
    scene.render.use_persistent_data = True
    cycles = scene.cycles
    cycles.device = 'CPU'
    cycles.samples = samples
    cycles.time_limit = time_limit
    cycles.adaptive_min_samples = 4
    cycles.adaptive_threshold = 0.08
    cycles.use_denoising = True
    cycles.denoiser = 'OPENIMAGEDENOISE'
    cycles.denoising_use_gpu = False
    cycles.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    cycles.max_bounces = 5
    cycles.diffuse_bounces = 3
    cycles.glossy_bounces = 2
    cycles.transmission_bounces = 4
    cycles.transparent_max_bounces = 8
    cycles.caustics_reflective = False
    cycles.caustics_refractive = False
    cycles.sample_clamp_indirect = 5
    return scene


def setup(model, solar, width, samples, threads, time_limit):
    scene = load_cycles(model, samples, threads, time_limit)
    scene.render.resolution_x = width
    scene.render.resolution_y = width // 2
    scene.view_settings.look = 'AgX - Medium Low Contrast'
    scene.view_settings.exposure = 1.6

    direction = blender_xyz(solar['direction']).normalized()
    world = bpy.data.worlds.new('Daylight')
    scene.world = world
    nodes = world.node_tree.nodes
    sky = nodes.new('ShaderNodeTexSky')
    sky.sky_type = 'HOSEK_WILKIE'
    sky.sun_direction = direction
    sky.turbidity = 2.8
    sky.ground_albedo = 0.3
    background = nodes.get('Background')
    background.inputs['Strength'].default_value = 0.7
    world.node_tree.links.new(sky.outputs['Color'], background.inputs['Color'])

    light = bpy.data.lights.new('Sun', 'SUN')
    light.energy = max(2, min(5, solar['intensity']))
    light.angle = math.radians(1.1)
    light.color = solar['color']
    sun = bpy.data.objects.new('Sun', light)
    scene.collection.objects.link(sun)
    sun.rotation_euler = (-direction).to_track_quat('-Z', 'Y').to_euler()

    # Broad, warm indirect fill gives the camera an interior exposure in all directions.
    fill_light = bpy.data.lights.new('Interior fill', 'POINT')
    fill_light.energy = 72
    fill_light.color = (1.0, 0.89, 0.77)
    fill_light.shadow_soft_size = 0.65
    fill = bpy.data.objects.new('Interior fill', fill_light)
    scene.collection.objects.link(fill)

    lens = bpy.data.cameras.new('360° camera')
    lens.type = 'PANO'
    lens.panorama_type = 'EQUIRECTANGULAR'
    lens.clip_end = 10000
    camera = bpy.data.objects.new('360° camera', lens)
    scene.collection.objects.link(camera)
    scene.camera = camera
    # At u=0.5 the viewer looks along Three.js +X, with +Z at the right.
    forward = blender_xyz((1, 0, 0))
    up = Vector((0, 0, 1))
    right = forward.cross(up)
    camera.rotation_mode = 'QUATERNION'
    camera.rotation_quaternion = Matrix((right, up, -forward)).transposed().to_quaternion()
    return scene, camera, fill


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('scene_dir', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('homes', nargs='*')
    parser.add_argument('--width', type=int, default=1536)
    parser.add_argument('--samples', type=int, default=12)
    parser.add_argument('--threads', type=int, default=4)
    parser.add_argument('--time-limit', type=float, default=0, help='Optional sampling time limit per panorama in seconds')
    parser.add_argument('--stop', action='append', dest='stops', help='Render only this view ID')
    args = parser.parse_args()
    if args.width < 2 or args.width % 2:
        parser.error('--width must be an even positive number')
    exports = [args.scene_dir / f'{name}.json' for name in args.homes] if args.homes else sorted(args.scene_dir.glob('*.json'))
    args.output.mkdir(exist_ok=True, parents=True)
    with TemporaryDirectory() as work:
        png = Path(work) / 'pano.png'
        for export in exports:
            info = json.loads(export.read_text())
            pending = [(view, pos) for view, pos in info['poses'].items()
                       if (not args.stops or view in args.stops)
                       and not (args.output / f'{export.stem}-pano-{view}.webp').exists()]
            if not pending:
                continue
            scene, camera, fill = setup(export.with_suffix('.glb'), info['sun'], args.width, args.samples, args.threads, args.time_limit)
            for view, pos in pending:
                output = args.output / f'{export.stem}-pano-{view}.webp'
                print(f'Rendering {output.name}', flush=True)
                start = monotonic()
                camera.location = blender_xyz(pos)
                fill.location = camera.location + Vector((0, 0, 0.6))
                scene.render.filepath = str(png)
                bpy.ops.render.render(write_still=True)
                with Image.open(png) as image:
                    partial = output.with_suffix('.partial')
                    image.save(partial, 'WEBP', quality=88, method=5)
                    partial.rename(output)
                print(f'Saved {output.name} in {monotonic() - start:.1f}s', flush=True)


if __name__ == '__main__':
    main()
