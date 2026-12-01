#!/usr/bin/env python3
"""Render the app's sampled tour in one persistent CPU Cycles scene."""
import json
import math
from pathlib import Path
from time import monotonic, process_time

import bpy
from PIL import Image

from look import apply_materials, lighting, xyz
from render import configure_camera, finish_compositor, finish_image, panoramas
from site_dressing import Scans, dress_site


def valid_frame(path, size):
    try:
        with Image.open(path) as frame:
            if frame.format != 'PNG' or frame.size != size:
                return False
            frame.verify()
        return True
    except (OSError, SyntaxError, ValueError):
        return False


def place_camera(camera, pose, width, height):
    yaw, pitch = pose['yaw'], pose['pitch']
    forward = xyz((-math.sin(yaw) * math.cos(pitch), math.sin(pitch), -math.cos(yaw) * math.cos(pitch)))
    camera.location = xyz(pose['position'])
    camera.rotation_euler = forward.to_track_quat('-Z', 'Y').to_euler()
    camera.data.lens = 18 / ((width / height) * math.tan(math.radians(pose['fov']) / 2))
    camera.data.dof.focus_distance = 4 if pose['interior'] else 26


def main(plan):
    start = monotonic()
    cpu_start = process_time()
    prefix = Path(plan['export'])
    target = Path(plan['frames'])
    target.mkdir(parents=True, exist_ok=True)
    width, height = plan['width'], plan['height']
    meta = json.loads(prefix.with_suffix('.json').read_text())
    frames = meta['tour']
    paths = [target / f'{index:05}.png' for index in range(len(frames))]
    prior = [valid_frame(path, (width, height)) for path in paths]
    print(f'{plan["home"]}: {sum(prior)}/{len(frames)} valid frames on disk', flush=True)
    if all(prior):
        return
    scene = panoramas.load_cycles(prefix.with_suffix('.glb'), plan['samples'], 3, 0)
    scene.cycles.use_light_tree = True
    scene.cycles.adaptive_min_samples = min(3, plan['samples'])
    scene.cycles.adaptive_threshold = 0.15
    scene.cycles.seed = 111
    scene.cycles.use_animated_seed = False
    scene.cycles.sample_clamp_direct = 9
    desert = meta['ground'] in {'desert', 'gravel'}
    dress_site(scene, meta, plan['home'], desert, Scans(scene, plan['plants']))
    shot = {**plan['shot'], 'kind': 'interior',
            'skyTuning': {'cloudSheets': True, 'cameraOnlySky': True}}
    apply_materials(scene, desert, shot['light'])
    lighting(scene, meta, shot)
    configure_camera(scene, meta['poses']['hero'])
    camera = scene.camera
    camera.data.clip_start = 0.055
    camera.data.dof.aperture_fstop = 8
    look = scene.view_settings
    look.look = 'AgX - Medium High Contrast'
    look.use_white_balance = True
    look.white_balance_temperature = 6250
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.use_file_extension = False
    finish_compositor(scene, target, False)
    raw_path = target / '.raw.png'
    staged = target / '.frame.partial'
    scene.render.filepath = str(raw_path)
    seen = {}
    for index, (pose, path, cached) in enumerate(zip(frames, paths, prior)):
        key = (tuple(pose['position']), pose['yaw'], pose['pitch'], pose['fov'], pose['interior'])
        if not cached:
            if key in seen:
                staged.unlink(missing_ok=True)
                staged.hardlink_to(seen[key])
            else:
                place_camera(camera, pose, width, height)
                look.exposure = 2.20 if pose['interior'] else 1.28
                bpy.ops.render.render(write_still=True)
                with Image.open(raw_path) as raw:
                    finish_image(raw.convert('RGB')).save(staged, 'PNG', compress_level=2)
            staged.replace(path)
            print(f'{plan["home"]}: frame {index + 1}/{len(frames)} ({pose["title"]}), '
                  f'{monotonic() - start:.1f}s wall, {process_time() - cpu_start:.1f}s CPU', flush=True)
        seen[key] = path
    raw_path.unlink(missing_ok=True)


if __name__ == '__main__':
    import sys
    main(json.loads(Path(sys.argv[1]).read_text()))
