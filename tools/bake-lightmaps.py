#!/usr/bin/env python3
"""Offline Cycles lighting bake. Transport, chart gutters and RGBE packing follow Variant A's tools/bake/bake.py.

The atlas stores diffuse irradiance from an unobstructed sky through the apertures,
indirect skylight, and indirect sunlight. Three.js shades the direct sun live.
"""
import argparse
import ctypes as c
import io
import json
import math
from pathlib import Path
from time import monotonic

import bpy
import cv2
import numpy as np
from mathutils import Vector
from PIL import Image


def pack_rgbe(rgb: np.ndarray) -> np.ndarray:
    m = rgb.max(axis=2)
    frac, exp = np.frexp(m)
    valid = m > 1e-32
    scale = np.where(valid, frac * 256.0 / np.maximum(m, 1e-32), 0)
    mant = np.clip(np.floor(rgb * scale[..., None]), 0, 255).astype(np.uint8)
    e = np.where(valid, exp + 128, 0).clip(0, 255).astype(np.uint8)
    h, w, _ = rgb.shape
    packed = np.zeros((h * 2, w, 3), np.uint8)
    packed[:h] = mant
    packed[h:] = e[..., None]
    return packed


def rgbe_webp(rgb: np.ndarray, path: Path) -> None:
    Image.fromarray(pack_rgbe(rgb), 'RGB').save(path, 'WEBP', lossless=True, quality=100, method=4)


def grow(rgb: np.ndarray, cover: np.ndarray, steps: int) -> np.ndarray:
    """Extend every chart into the empty gutter around it (so filtering never reads black)."""
    out = np.where(cover[..., None], rgb, 0).astype(np.float32)
    m = cover.astype(np.float32)
    for _ in range(steps):
        num = cv2.blur(out * m[..., None], (3, 3))
        den = cv2.blur(m, (3, 3))
        add = (m < 0.5) & (den > 0)
        out[add] = num[add] / den[add][..., None]
        m = np.where(add, 1.0, m).astype(np.float32)
    return out


def denoise(rgb: np.ndarray, cover: np.ndarray, pad_steps: int = 4) -> np.ndarray:
    """Fill gutters, denoise the atlas (OIDN, else a coverage-normalised blur), keep chart texels, refill gutters."""
    filled = grow(rgb, cover, pad_steps)
    out = oidn_lightmap(filled)
    if out is None:
        m = cover.astype(np.float32)
        num = cv2.GaussianBlur(rgb * m[..., None], (9, 9), 1.5)
        den = cv2.GaussianBlur(m, (9, 9), 1.5)
        out = num / np.maximum(den, 1e-6)[..., None]
    return grow(np.maximum(out, 0), cover, pad_steps)


def bake_pass(atlas, pass_filter: set[str]) -> np.ndarray:
    status = bpy.ops.object.bake(type='DIFFUSE', pass_filter=pass_filter, use_clear=True, margin=0)
    if 'FINISHED' not in status:
        raise RuntimeError(f'Cycles bake failed: {status}')
    px = np.empty(atlas.size[0] * atlas.size[1] * 4, np.float32)
    atlas.pixels.foreach_get(px)
    return px.reshape(atlas.size[1], atlas.size[0], 4)


def oidn_lightmap(rgb: np.ndarray) -> np.ndarray | None:
    # bpy wheels ship the CPU implementation alongside Cycles.
    bundled = Path(bpy.__file__).parent / 'lib' / 'libOpenImageDenoise.so.2'
    try:
        api = c.CDLL(str(bundled) if bundled.is_file() else bundled.name)
    except OSError as error:
        print(f'OIDN unavailable ({error}); using coverage-weighted Gaussian denoising')
        return None

    ptr, size = c.c_void_p, c.c_size_t
    signatures = {
        'NewDevice': (ptr, (c.c_int,)),
        'CommitDevice': (None, (ptr,)),
        'ReleaseDevice': (None, (ptr,)),
        'NewFilter': (ptr, (ptr, c.c_char_p)),
        'SetSharedFilterImage': (None, (ptr, c.c_char_p, ptr, c.c_int, size, size, size, size, size)),
        'CommitFilter': (None, (ptr,)),
        'SetFilterBool': (None, (ptr, c.c_char_p, c.c_bool)),
        'ExecuteFilter': (None, (ptr,)),
        'ReleaseFilter': (None, (ptr,)),
        'GetDeviceError': (c.c_int, (ptr, c.POINTER(c.c_char_p))),
    }
    for name, (result, params) in signatures.items():
        function = getattr(api, f'oidn{name}')
        function.restype = result
        function.argtypes = params

    device = api.oidnNewDevice(1)  # OIDN_DEVICE_TYPE_CPU
    if not device:
        print('OIDN CPU device unavailable; using coverage-weighted Gaussian denoising')
        return None
    try:
        api.oidnCommitDevice(device)
        message = c.c_char_p()
        source = np.ascontiguousarray(rgb, dtype=np.float32)
        output = np.empty_like(source)
        height, width, _ = source.shape
        # Some Blender wheels include the HDR RT weights but omit the RTLightmap weights.
        for kind in (b'RTLightmap', b'RT'):
            filt = api.oidnNewFilter(device, kind)
            if not filt:
                api.oidnGetDeviceError(device, c.byref(message))
                continue
            try:
                if kind == b'RT':
                    api.oidnSetFilterBool(filt, b'hdr', True)
                for name, array in [(b'color', source), (b'output', output)]:
                    api.oidnSetSharedFilterImage(filt, name, array.ctypes.data, 3, width, height, 0, 0, 0)
                api.oidnCommitFilter(filt)
                api.oidnExecuteFilter(filt)
                if not api.oidnGetDeviceError(device, c.byref(message)):
                    print(f'OIDN {kind.decode()} denoised')
                    return output
            finally:
                api.oidnReleaseFilter(filt)
        print(f'OIDN failed ({message.value}); using coverage-weighted Gaussian denoising')
        return None
    finally:
        api.oidnReleaseDevice(device)


def select(objects):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def setup(source, levels, threads):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.render.threads_mode = 'FIXED'
    sc.render.threads = threads
    cy = sc.cycles
    cy.device = 'CPU'
    cy.use_denoising = False
    cy.max_bounces = 8
    cy.diffuse_bounces = 6
    cy.glossy_bounces = 1
    cy.transmission_bounces = 0
    cy.transparent_max_bounces = 0
    cy.caustics_reflective = False
    cy.caustics_refractive = False
    cy.sample_clamp_indirect = 6.0
    sc.render.bake.margin = 0
    sc.render.bake.target = 'IMAGE_TEXTURES'

    bpy.ops.import_scene.gltf(filepath=str(source / 'scene.glb'))
    for material in bpy.data.materials:
        if not material.use_nodes:
            continue
        nodes = material.node_tree.nodes
        shader = next((node for node in nodes if node.type == 'BSDF_PRINCIPLED'), None)
        out = next((node for node in nodes if node.type == 'OUTPUT_MATERIAL'), None)
        if shader and out:
            diffuse = nodes.new('ShaderNodeBsdfDiffuse')
            diffuse.inputs['Color'].default_value = shader.inputs['Base Color'].default_value
            material.node_tree.links.new(diffuse.outputs[0], out.inputs['Surface'])

    targets = {}
    for level in levels:
        name = f"LM_{level['id']}"
        objects = [obj for obj in sc.objects if obj.type == 'MESH' and obj.name.split('.')[0] == name]
        if len(objects) != len(level['meshes']):
            raise RuntimeError(f"{name}: expected {len(level['meshes'])} receivers, found {len(objects)}")
        select(objects)
        # Cycles bakes each selected object separately. A joined receiver traces the atlas once.
        if len(objects) > 1:
            bpy.ops.object.join()
        targets[level['id']] = bpy.context.view_layer.objects.active

    world = bpy.data.worlds.new('Bake world')
    sc.world = world
    world.use_nodes = True
    nt = world.node_tree
    env = nt.nodes.new('ShaderNodeTexEnvironment')
    bg = nt.nodes['Background']
    nt.links.new(env.outputs['Color'], bg.inputs['Color'])

    light = bpy.data.lights.new('Bounce sun', 'SUN')
    light.angle = math.radians(1.5)
    sun = bpy.data.objects.new('Bounce sun', light)
    sc.collection.objects.link(sun)
    sun.rotation_mode = 'QUATERNION'
    return sc, targets, env, bg, sun


def set_sky(source, preset, env, sun):
    width, height = preset['sky']['width'], preset['sky']['height']
    pixels = np.fromfile(source, dtype='<f4').reshape(height, width, 3)
    # WebGL readback and Blender's pixel buffer both start at the bottom (nadir).
    rgba = np.ones((height, width, 4), np.float32)
    rgba[..., :3] = pixels
    image = bpy.data.images.new('Sky radiance', width, height, float_buffer=True)
    image.pixels.foreach_set(rgba.ravel())
    previous = env.image
    env.image = image
    if previous:
        bpy.data.images.remove(previous)
    x, y, z = preset['sun']['dir']
    sun.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector((x, -z, y)).normalized())
    rgb = preset['sun']['rgb']
    energy = max(rgb)
    sun.data.color = [channel / energy for channel in rgb] if energy > 0 else (1, 1, 1)
    return energy


def bake_level(sc, target, bg, sun, energy, level, samples, destination, neutral_daylight=False):
    select([target])
    sc.cycles.samples = samples
    atlas = bpy.data.images.new('Irradiance', level['width'], level['height'], float_buffer=True, alpha=True)
    nodes = []
    for material in set(target.data.materials):
        node = material.node_tree.nodes.new('ShaderNodeTexImage')
        node.image = atlas
        material.node_tree.nodes.active = node
        nodes.append((material, node))
    t0 = monotonic()
    try:
        print(f'{destination.name}: {level["width"]}×{level["height"]}, {samples} spp')
        sun.data.energy = 0
        bg.inputs['Strength'].default_value = 1
        sky = bake_pass(atlas, {'DIRECT', 'INDIRECT'})
        t1 = monotonic()
        print(f'  Sky transport completed in {t1-t0:.1f}s')
        cover = sky[..., 3] > 0.5
        # Calibrate the sun-free atmosphere and solar bounce independently.
        # The raster sun already provides the direct term in the house.
        total = sky[..., :3] * 3.0
        if energy > 0:
            sun.data.energy = energy
            bg.inputs['Strength'].default_value = 0
            total += 4.0 * bake_pass(atlas, {'INDIRECT'})[..., :3]
        t2 = monotonic()
        if cover.mean() < 0.08 or not np.isfinite(total).all() or total.max() <= 0:
            raise RuntimeError(f'Invalid Cycles bake for {destination.name}')
        total = denoise(np.maximum(total, 0), cover)
        if neutral_daylight:
            # Preserve the warm/cool relationship of the two presets while tempering
            # the sky's saturation on matte floor and plaster.
            luminance = total @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
            total = 0.72 * total + 0.28 * luminance[..., None]
        # glTF import flips UV V. Reverse that flip for the app's WebGL texture upload.
        rgbe_webp(np.ascontiguousarray(total[::-1] * math.pi), destination)
        print(f'BAKED {destination.name}: sky {t1-t0:.1f}s, sun {t2-t1:.1f}s, '
              f'coverage {cover.mean():.2f}, mean {total[cover].mean():.3f}, peak {total.max():.3f}')
    finally:
        for material, node in nodes:
            material.node_tree.nodes.remove(node)
        bpy.data.images.remove(atlas)


def fit_atlas_budget(paths, budget):
    total = sum(path.stat().st_size for path in paths)
    if total <= budget:
        return
    original = [np.array(Image.open(path).convert('RGB')) for path in paths]
    linear = []
    for pixels in original:
        height = pixels.shape[0] // 2
        exponent = pixels[height:, :, 0].astype(np.int16)
        multiplier = np.where(exponent > 0, np.exp2(exponent.astype(np.float32) - 136), 0)
        linear.append(pixels[:height].astype(np.float32) * multiplier[..., None])

    # Preserve colour precision on large homes by reducing atlas dimensions if
    # necessary. The normalized UVs and layout signature stay the same.
    for scale in (1.0, 0.82, 0.7, 0.6, 0.5):
        atlases = original if scale == 1.0 else [
            pack_rgbe(cv2.resize(rgb, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA))
            for rgb in linear
        ]
        for bits in (8, 7, 6, 5):
            if scale == 1.0 and bits == 8:
                continue
            encoded = []
            step = 1 << (8 - bits)
            for pixels in atlases:
                quantized = pixels.copy()
                height = pixels.shape[0] // 2
                mantissa = pixels[:height].astype(np.uint16)
                quantized[:height] = np.minimum(256 - step, ((mantissa + step // 2) // step) * step)
                buffer = io.BytesIO()
                Image.fromarray(quantized, 'RGB').save(buffer, 'WEBP', lossless=True, quality=100, method=4)
                encoded.append(buffer.getvalue())
            size = sum(map(len, encoded))
            if size <= budget:
                for path, payload in zip(paths, encoded):
                    path.write_bytes(payload)
                print(f'Packed RGBE at {scale:g} scale with {bits}-bit mantissas: {total} → {size} bytes')
                return
    raise RuntimeError(f'Lightmap atlases exceed transfer budget: {total} bytes (limit {budget})')


def write_result_manifest(manifest, destination):
    for level in manifest['levels']:
        widths_and_heights = set()
        for preset in ('day', 'golden'):
            with Image.open(destination / f"{level['id']}-{preset}.webp") as atlas:
                if atlas.height % 2 != 0:
                    raise RuntimeError(f"Malformed RGBE atlas for {level['id']}/{preset}")
                widths_and_heights.add((atlas.width, atlas.height // 2))
        if len(widths_and_heights) != 1:
            raise RuntimeError(f"Preset atlas sizes differ for {level['id']}")
        level['width'], level['height'] = widths_and_heights.pop()
    (destination / 'manifest.json').write_text(json.dumps(manifest, separators=(',', ':')))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('destination', type=Path)
    parser.add_argument('--threads', type=int, default=4)
    parser.add_argument('--pack-only', action='store_true')
    parser.add_argument('--budget', type=int, default=1_500_000)
    parser.add_argument('--samples', type=int, nargs=2, metavar=('GOLDEN', 'DAY'), default=(128, 64))
    args = parser.parse_args()
    if min(args.samples) < 1:
        parser.error('sample counts must be positive')
    cv2.setNumThreads(args.threads)
    manifest = json.loads((args.source / 'manifest.json').read_text())
    presets = json.loads((args.source / 'presets.json').read_text())
    levels = manifest['levels']
    paths = []
    if not args.pack_only:
        sc, targets, env, bg, sun = setup(args.source, levels, args.threads)
    for name, samples in zip(('golden', 'day'), args.samples, strict=True):
        if not args.pack_only:
            energy = set_sky(args.source / f'{name}.sky.f32', presets[name], env, sun)
        for level in levels:
            level_id = level['id']
            destination = args.destination / f'{level_id}-{name}.webp'
            paths.append(destination)
            if not args.pack_only:
                bake_level(sc, targets[level_id], bg, sun, energy, level, samples, destination, neutral_daylight='style' in manifest)
    overhead = sum((args.source / name).stat().st_size for name in ('manifest.json', 'uv.bin'))
    fit_atlas_budget(paths, args.budget - overhead)
    write_result_manifest(manifest, args.destination)


if __name__ == '__main__':
    main()
