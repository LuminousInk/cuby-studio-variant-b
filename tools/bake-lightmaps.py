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
from itertools import combinations
from pathlib import Path
from struct import unpack_from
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


def unpack_rgbe(pixels: np.ndarray) -> np.ndarray:
    height = pixels.shape[0] // 2
    exponent = pixels[height:, :, 0].astype(np.int16)
    multiplier = np.where(exponent > 0, np.exp2(exponent.astype(np.float32) - 136), 0)
    return pixels[:height].astype(np.float32) * multiplier[..., None]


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


def extend_chart_edges(rgb: np.ndarray, cover: np.ndarray, steps: int) -> np.ndarray:
    """Copy the nearest covered texel into the gutter, including at chart corners."""
    distance, labels = cv2.distanceTransformWithLabels(
        (~cover).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL
    )
    palette = np.zeros((int(labels.max()) + 1, 3), np.float32)
    palette[labels[cover]] = rgb[cover]
    return np.where((distance <= steps)[..., None], palette[labels], 0)


def denoise(rgb: np.ndarray, cover: np.ndarray, guides=None, pad_steps: int = 4, preserve_chart_edges: bool = False) -> np.ndarray:
    """Fill gutters, denoise the atlas (OIDN, else a coverage-normalised blur), keep chart texels, refill gutters."""
    extend = extend_chart_edges if guides is not None else grow
    filled = extend(rgb, cover, pad_steps)
    out = oidn_lightmap(filled, guides)
    if out is None:
        if guides is not None:
            raise RuntimeError('A production lightmap requires guided OIDN denoising')
        m = cover.astype(np.float32)
        num = cv2.GaussianBlur(rgb * m[..., None], (9, 9), 1.5)
        den = cv2.GaussianBlur(m, (9, 9), 1.5)
        out = num / np.maximum(den, 1e-6)[..., None]
    if preserve_chart_edges:
        distance = cv2.distanceTransform(cover.astype(np.uint8), cv2.DIST_L2, 5)
        weight = np.clip((distance - 8) / 4, 0, 1)[..., None]
        out = rgb * (1 - weight) + out * weight
    return extend(np.maximum(out, 0), cover, pad_steps)


def bake_pass(atlas, pass_filter: set[str] | None = None) -> np.ndarray:
    options = {'type': 'DIFFUSE', 'pass_filter': pass_filter} if pass_filter is not None else {
        'type': 'NORMAL', 'normal_space': 'OBJECT'
    }
    status = bpy.ops.object.bake(**options, use_clear=True, margin=0)
    if 'FINISHED' not in status:
        raise RuntimeError(f'Cycles bake failed: {status}')
    px = np.empty(atlas.size[0] * atlas.size[1] * 4, np.float32)
    atlas.pixels.foreach_get(px)
    return px.reshape(atlas.size[1], atlas.size[0], 4)


def oidn_lightmap(rgb: np.ndarray, guides=None) -> np.ndarray | None:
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
        for kind in ((b'RT',) if guides is not None else (b'RTLightmap', b'RT')):
            filt = api.oidnNewFilter(device, kind)
            if not filt:
                api.oidnGetDeviceError(device, c.byref(message))
                continue
            try:
                if kind == b'RT':
                    api.oidnSetFilterBool(filt, b'hdr', True)
                images = [(b'color', source), (b'output', output)]
                if guides is not None:
                    images.extend(zip((b'albedo', b'normal'), guides, strict=True))
                    api.oidnSetFilterBool(filt, b'cleanAux', True)
                for name, array in images:
                    api.oidnSetSharedFilterImage(filt, name, array.ctypes.data, 3, width, height, 0, 0, 0)
                api.oidnCommitFilter(filt)
                api.oidnExecuteFilter(filt)
                if not api.oidnGetDeviceError(device, c.byref(message)):
                    print(f'OIDN {kind.decode()} denoised' + (' with albedo and object-space normals' if guides is not None else ''))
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


def bake_level(sc, target, bg, sun, energy, level, samples, destination, guide_cache=None, resume=False, listing=False):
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
        padding = 3 if listing else 4
        if guide_cache is not None and level['id'] not in guide_cache:
            albedo = bake_pass(atlas, {'COLOR'})
            cover = albedo[..., 3] > 0.5
            normal = bake_pass(atlas)[..., :3] * 2 - 1
            guide_cache[level['id']] = (
                extend_chart_edges(albedo[..., :3], cover, padding),
                extend_chart_edges(normal, cover, padding),
            )
        threshold = f', adaptive noise {sc.cycles.adaptive_threshold:g}' if guide_cache is not None else ''
        print(f'{destination.name}: {level["width"]}×{level["height"]}, {samples} spp{threshold}')
        sun.data.energy = 0
        bg.inputs['Strength'].default_value = 1
        checkpoint = destination.with_suffix('.sky.npy')
        if resume and checkpoint.is_file():
            sky = np.load(checkpoint, allow_pickle=False)
            print(f'  Resuming with {checkpoint.name}')
        else:
            sky = bake_pass(atlas, {'DIRECT', 'INDIRECT'})
            if resume:
                pending = checkpoint.with_suffix('.tmp.npy')
                np.save(pending, sky, allow_pickle=False)
                pending.replace(checkpoint)
        t1 = monotonic()
        print(f'  Sky transport completed in {t1-t0:.1f}s')
        cover = sky[..., 3] > 0.5
        # Calibrate the sun-free atmosphere and solar bounce independently.
        # The raster sun already provides the direct term in the house.
        total = sky[..., :3] * (1.5 if listing else 3.0)
        if energy > 0:
            sun.data.energy = energy
            bg.inputs['Strength'].default_value = 0
            total += (1.5 if listing else 4.0) * bake_pass(atlas, {'INDIRECT'})[..., :3]
        t2 = monotonic()
        if cover.mean() < 0.08 or not np.isfinite(total).all() or total.max() <= 0:
            raise RuntimeError(f'Invalid Cycles bake for {destination.name}')
        guides = guide_cache.get(level['id']) if guide_cache is not None else None
        total = denoise(np.maximum(total, 0), cover, guides, padding, preserve_chart_edges=listing)
        if guide_cache is not None:
            # Preserve the warm/cool relationship of the two presets while tempering
            # the sky's saturation on matte floor and plaster.
            luminance = total @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
            desaturation = 0.10 if listing else 0.28
            total = (1 - desaturation) * total + desaturation * luminance[..., None]
        # glTF import flips UV V. Reverse that flip for the app's WebGL texture upload.
        pending = destination.with_suffix('.tmp.webp')
        try:
            rgbe_webp(np.ascontiguousarray(total[::-1] * math.pi), pending)
            pending.replace(destination)
            checkpoint.unlink(missing_ok=True)
        finally:
            pending.unlink(missing_ok=True)
        print(f'BAKED {destination.name}: sky {t1-t0:.1f}s, sun {t2-t1:.1f}s, '
              f'coverage {cover.mean():.2f}, mean {total[cover].mean():.3f}, peak {total.max():.3f}')
    finally:
        for material, node in nodes:
            material.node_tree.nodes.remove(node)
        bpy.data.images.remove(atlas)


def fit_atlas_budget(paths, budget, listing=False):
    total = sum(path.stat().st_size for path in paths)
    if total <= budget:
        return
    original = [np.array(Image.open(path).convert('RGB')) for path in paths]
    linear = [unpack_rgbe(pixels) for pixels in original]

    # Preserve colour precision on large homes by reducing atlas dimensions if
    # necessary. The normalized UVs and layout signature stay the same.
    attempts = [(scale, bits) for scale in (1.0, 0.92) for bits in (8, 7, 6, 5, 4)
                if (scale, bits) != (1.0, 8)]
    if listing:
        attempts.sort(key=lambda attempt: (attempt[1] < 7, -attempt[0], -attempt[1]))
    resized = None
    for scale, bits in attempts:
        if scale != 1 and resized is None:
            resized = [pack_rgbe(cv2.resize(rgb, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA))
                       for rgb in linear]
        atlases = original if scale == 1 else resized
        encoded = []
        step = 1 << (8 - bits)
        for pixels in atlases:
            quantized = pixels.copy()
            height = pixels.shape[0] // 2
            mantissa = pixels[:height].astype(np.uint16)
            # A small ordered dither preserves the average irradiance after quantization.
            if listing and step > 1:
                y, x = np.ogrid[:height, :pixels.shape[1]]
                offset = (np.array([[0, 2], [3, 1]])[y % 2, x % 2] + 0.5) * (step / 4)
                rounded = np.floor((mantissa + offset[..., None]) / step) * step
            else:
                rounded = ((mantissa + step // 2) // step) * step
            quantized[:height] = np.minimum(256 - step, rounded)
            buffer = io.BytesIO()
            Image.fromarray(quantized, 'RGB').save(buffer, 'WEBP', lossless=True, quality=100, method=4)
            encoded.append(buffer.getvalue())
        size = sum(map(len, encoded))
        if size <= budget:
            for path, payload in zip(paths, encoded):
                path.write_bytes(payload)
            print(f'{size} bytes: {scale:.0%} atlas scale, {bits}-bit mantissas')
            return

    raise RuntimeError(f'Lightmap atlases exceed transfer budget: {total} bytes (limit {budget})')


SHELL_RECEIVERS = ('/walls:wallInt', '/ceilings:ceiling')


def receiver_geometry(source, level, suffixes):
    """Load the world triangles and atlas UVs of the selected glTF receivers."""
    glb = (source / 'scene.glb').read_bytes()
    size = unpack_from('<I', glb, 12)[0]
    document = json.loads(glb[20:20 + size])
    payload = memoryview(glb)[28 + size:]

    def read_accessor(index, columns):
        entry = document['accessors'][index]
        view = document['bufferViews'][entry['bufferView']]
        dtype = {5123: '<u2', 5125: '<u4', 5126: '<f4'}[entry['componentType']]
        offset = view.get('byteOffset', 0) + entry.get('byteOffset', 0)
        return np.frombuffer(payload, dtype, entry['count'] * columns, offset).reshape(-1, columns)

    shell = [mesh for mesh in level['meshes'] if mesh['id'].endswith(suffixes)]
    shell_ids = {mesh['id'] for mesh in shell}
    shell_sizes = {(mesh['vertices'], mesh['indices']) for mesh in shell}
    for node in document['nodes']:
        if node.get('name') != f"LM_{level['id']}":
            continue
        primitive = document['meshes'][node['mesh']]['primitives'][0]
        uv = read_accessor(primitive['attributes']['TEXCOORD_0'], 2)
        indices = read_accessor(primitive['indices'], 1).reshape(-1, 3)
        receiver = node.get('extras', {}).get('lightmapReceiver')
        is_shell = receiver in shell_ids if receiver else (len(uv), indices.size) in shell_sizes
        if is_shell:
            position = read_accessor(primitive['attributes']['POSITION'], 3)
            yield position, uv, indices


def receiver_charts(source, level, width, height, suffixes):
    """Rasterize selected receiver charts in the exported glTF UVs."""
    coverage = np.zeros((height, width), np.uint8)
    for _, uv, indices in receiver_geometry(source, level, suffixes):
        coords = np.round((uv * (width, height) - 0.5) * 32).astype(np.int32)
        for triangle in coords[indices]:
            if abs(cv2.contourArea(triangle)) > 0:
                cv2.fillConvexPoly(coverage, triangle, 1, shift=5)
    return coverage


def store_receiver_changes(path, pixels, rgb, updated):
    if updated.any():
        extended = extend_chart_edges(rgb, updated, 4)
        replace = (extended.max(axis=-1) > 0) | updated
        packed = pack_rgbe(extended)
        mask = np.concatenate((replace, replace))
        pixels[mask] = packed[mask]
        Image.fromarray(pixels, 'RGB').save(path, 'WEBP', lossless=True, quality=100, method=4)


def filter_receivers(path, source, level, suffixes, sigma, min_extent, min_area, max_extent=None):
    """Clean up diffuse noise within each chart after OIDN."""
    with Image.open(path) as encoded:
        pixels = np.array(encoded.convert('RGB'))
    rgb = unpack_rgbe(pixels)
    height, width, _ = rgb.shape
    shell = receiver_charts(source, level, width, height, suffixes)
    count, labels, bounds, _ = cv2.connectedComponentsWithStats(shell)
    updated = np.zeros_like(shell, dtype=bool)
    for index in range(1, count):
        x, y, w, h, area = bounds[index]
        extent = min(w, h)
        if extent < min_extent or area < min_area or (max_extent is not None and extent > max_extent):
            continue
        section = np.s_[y:y + h, x:x + w]
        mask = labels[section] == index
        image = rgb[section]
        weights = mask.astype(np.float32)
        den = cv2.GaussianBlur(weights, (0, 0), sigma, borderType=cv2.BORDER_CONSTANT)
        num = cv2.GaussianBlur(image * weights[..., None], (0, 0), sigma, borderType=cv2.BORDER_CONSTANT)
        image[mask] = 0.09 * image[mask] + 0.91 * num[mask] / np.maximum(den[mask, None], 1e-6)
        updated[section] |= mask
    store_receiver_changes(path, pixels, rgb, updated)


def coplanar_chart_edges(source, level, width, height):
    for positions, uv, indices in receiver_geometry(source, level, SHELL_RECEIVERS):
        coords = uv * (width, height) - 0.5
        keys = [tuple(vertex) for vertex in np.round(positions, 4)]
        edges = {}
        for a, b, c in indices:
            normal = np.cross(positions[b] - positions[a], positions[c] - positions[a])
            length = np.linalg.norm(normal)
            if length < 1e-6:
                continue
            normal /= length
            for start, end, opposite in ((a, b, c), (b, c, a), (c, a, b)):
                if keys[start] == keys[end]:
                    continue
                edge = (keys[start], keys[end])
                edges.setdefault(tuple(sorted(edge)), []).append((edge, normal, coords[[start, end, opposite]]))
        for adjacent in edges.values():
            for (edge_a, normal_a, uv_a), (edge_b, normal_b, uv_b) in combinations(adjacent, 2):
                if edge_a == edge_b or normal_a @ normal_b < 0.999:
                    continue
                uv_b = uv_b[[1, 0, 2]]
                if np.max(abs(uv_a[:2] - uv_b[:2])) > 0.5:
                    yield uv_a, uv_b


def balance_edge(rgb, labels, corrections, weights, edge, other):
    """Match two charts at the edge, tapering the correction into the receiving chart."""
    start, end, inside = edge
    direction = end - start
    length = np.linalg.norm(direction)
    if length < 4:
        return
    inward = np.array([-direction[1], direction[0]]) / length
    if (inside - start) @ inward < 0:
        inward *= -1
    height, width = labels.shape
    middle = (start + end) / 2 + inward
    mx, my = np.clip(np.round(middle).astype(int), (0, 0), (width - 1, height - 1))
    label = labels[my, mx]
    if label == 0:
        return
    radius = 6
    x0, y0 = np.maximum(0, np.floor(np.minimum(start, end) - radius).astype(int))
    x1, y1 = np.minimum((width, height), np.ceil(np.maximum(start, end) + radius + 1).astype(int))
    section = np.s_[y0:y1, x0:x1]
    y, x = np.mgrid[y0:y1, x0:x1]
    offsets = np.stack((x, y), axis=-1) - start
    t = offsets @ direction / (length * length)
    depth = offsets @ inward
    mask = (labels[section] == label) & (t >= 0) & (t <= 1) & (depth >= -0.5) & (depth < radius)
    if not mask.any():
        return

    def along(vertices):
        points = vertices[0] + t[mask, None] * (vertices[1] - vertices[0])
        map_x, map_y = points.T.astype(np.float32)[:, None, :]
        return cv2.remap(rgb, map_x, map_y, cv2.INTER_LINEAR)[0]

    fade = np.clip((radius - depth[mask]) / (radius - 0.75), 0, 1)
    fade *= fade * (3 - 2 * fade)
    corrections[section][mask] += (along(other) - along(edge)) * (0.5 * fade[:, None])
    weights[section][mask] += fade


def balance_shell_seams(path, source, level):
    with Image.open(path) as encoded:
        pixels = np.array(encoded.convert('RGB'))
    rgb = unpack_rgbe(pixels)
    height, width, _ = rgb.shape
    edges = list(coplanar_chart_edges(source, level, width, height))
    if not edges:
        return
    shell = receiver_charts(source, level, width, height, SHELL_RECEIVERS)
    _, labels = cv2.connectedComponents(shell)
    corrections = np.zeros_like(rgb)
    weights = np.zeros_like(shell, dtype=np.float32)
    for a, b in edges:
        balance_edge(rgb, labels, corrections, weights, a, b)
        balance_edge(rgb, labels, corrections, weights, b, a)
    updated = weights > 0
    rgb[updated] = np.maximum(rgb[updated] + corrections[updated] / np.maximum(weights[updated, None], 1), 0)
    # Dilate the affected charts, so interpolation uses the corrected edge on both sides.
    affected = np.isin(labels, np.unique(labels[updated]))
    store_receiver_changes(path, pixels, rgb, affected)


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
    pending = destination / 'manifest.tmp.json'
    pending.write_text(json.dumps(manifest, separators=(',', ':')))
    pending.replace(destination / 'manifest.json')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('destination', type=Path)
    parser.add_argument('--threads', type=int, default=4)
    parser.add_argument('--pack-only', action='store_true')
    parser.add_argument('--resume', action='store_true', help='reuse completed atlases from this bake and cache')
    parser.add_argument('--budget', type=int, default=1_500_000)
    parser.add_argument('--samples', type=int, nargs=2, metavar=('GOLDEN', 'DAY'), default=(512, 512))
    args = parser.parse_args()
    if min(args.samples) < 1:
        parser.error('sample counts must be positive')
    if not args.pack_only:
        args.destination.mkdir(parents=True, exist_ok=True)
    cv2.setNumThreads(args.threads)
    manifest = json.loads((args.source / 'manifest.json').read_text())
    presets = json.loads((args.source / 'presets.json').read_text())
    levels = manifest['levels']
    listing = 'style' in manifest
    guide_cache = {}
    paths = []
    rendered = []
    scene = None
    output_manifest = args.destination / 'manifest.json'
    previous = json.loads(output_manifest.read_text()) if output_manifest.exists() else {}
    for name, samples in zip(('golden', 'day'), args.samples, strict=True):
        energy = None
        for level in levels:
            level_id = level['id']
            destination = args.destination / f'{level_id}-{name}.webp'
            paths.append(destination)
            if args.pack_only:
                continue
            if args.resume and destination.is_file():
                try:
                    with Image.open(destination) as atlas:
                        atlas.load()
                        if atlas.size == (level['width'], level['height'] * 2):
                            print(f'Resuming with {destination.name}')
                            continue
                except OSError:
                    pass
            if scene is None:
                scene = setup(args.source, levels, args.threads)
                sc, targets, env, bg, sun = scene
                sc.cycles.use_adaptive_sampling = True
                sc.cycles.adaptive_threshold = 0.009
                sc.cycles.adaptive_min_samples = 64 if listing else 24
            if energy is None:
                energy = set_sky(args.source / f'{name}.sky.f32', presets[name], env, sun)
            bake_level(sc, targets[level_id], bg, sun, energy, level, samples, destination, guide_cache, args.resume, listing)
            rendered.append(destination)
    if listing:
        # High-sample LA atlases already use normals and albedo as OIDN guides.
        # Preserve the corners and reveals by skipping the second Gaussian pass.
        manifest_bytes = (args.source / 'manifest.json').stat().st_size
    else:
        for path in rendered if previous.get('shellFiltered') else paths:
            level_id = path.name.rsplit('-', 1)[0]
            filter_receivers(path, args.source, next(level for level in levels if level['id'] == level_id),
                             SHELL_RECEIVERS, 3.4, 12, 200)
        manifest['shellFiltered'] = True
        for path in rendered if previous.get('shellSeamsBalanced') else paths:
            level_id = path.name.rsplit('-', 1)[0]
            balance_shell_seams(path, args.source, next(level for level in levels if level['id'] == level_id))
        manifest['shellSeamsBalanced'] = True
        manifest_bytes = len(json.dumps(manifest, separators=(',', ':')))
    overhead = (args.source / 'uv.bin').stat().st_size + manifest_bytes
    fit_atlas_budget(paths, args.budget - overhead, listing)
    write_result_manifest(manifest, args.destination)


if __name__ == '__main__':
    main()
