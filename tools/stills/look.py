"""Offline lighting and material translation for Cuby's existing glTF scene."""
import json
import math
import os
import random
from io import BytesIO
from pathlib import Path
import struct

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image

ASSETS = Path(__file__).resolve().parents[2] / 'live/public/assets'


def link_input(links, source, destination):
    if source.is_linked:
        links.new(source.links[0].from_socket, destination)
    else:
        destination.default_value = source.default_value


def light(scene, name, kind, position=None):
    data = bpy.data.lights.new(name, kind)
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    if position is not None:
        obj.location = xyz(position)
    return obj


def xyz(point):
    x, y, z = point
    return Vector((x, -z, y))


def window_exposure(scene, openings, stops):
    # Variant A's camera-ray filter keeps the view through the glazing legible
    # while retaining its full contribution to transport and reflections.
    mat = bpy.data.materials.new('Window exposure filter')
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    rays = nodes.new('ShaderNodeLightPath')
    gain = nodes.new('ShaderNodeMath')
    gain.operation = 'MULTIPLY_ADD'
    gain.inputs[1].default_value = 2 ** stops - 1
    gain.inputs[2].default_value = 1
    links.new(rays.outputs['Is Camera Ray'], gain.inputs[0])
    transparent = nodes.new('ShaderNodeBsdfTransparent')
    links.new(gain.outputs[0], transparent.inputs[0])
    links.new(transparent.outputs[0], nodes['Material Output'].inputs['Surface'])
    up = Vector((0, 0, 1))
    for opening in openings:
        inward = xyz(opening['inward'])
        center = xyz(opening['position']) - inward * 0.20
        right = inward.cross(up) * (opening['width'] / 2 + 0.045)
        top = up * (opening['height'] / 2 + 0.045)
        mesh = bpy.data.meshes.new('Window exposure filter')
        mesh.from_pydata([center - right - top, center + right - top,
                          center + right + top, center - right + top], [], [(0, 1, 2, 3)])
        mesh.materials.append(mat)
        scene.collection.objects.link(bpy.data.objects.new(mesh.name, mesh))


def sky_image(preset, azimuth, evening=False):
    key = 'dusk' if preset == 'dusk' else 'day'
    if evening:
        key = 'evening'
        source_sky = bpy.data.images.load(os.environ['CUBY_CYCLES_EVENING_SKY'])
        w, h = source_sky.size
        pixels = np.empty(w * h * 4, dtype=np.float32)
        source_sky.pixels.foreach_get(pixels)
        rgb = pixels.reshape(h, w, 4)[::-1, :, :3].copy()
        lum = rgb[:h // 2] @ (0.2126, 0.7152, 0.0722)
        source = (np.unravel_index(lum.argmax(), lum.shape)[1] + 0.5) / w
        bpy.data.images.remove(source_sky)
    else:
        # pack.mjs stores lossless Radiance RGBE in two halves of one image.
        path = ASSETS / 'hdri' / key
        info = json.loads(path.with_suffix('.json').read_text())
        w, h = info['width'], info['height']
        with Image.open(path.with_suffix('.webp')) as image:
            packed = np.asarray(image.convert('RGB'))
        exponent = packed[:, w:, 0].astype(np.int32)
        rgb = packed[:, :w].astype(np.float32) * np.ldexp((exponent != 0).astype(np.float32), exponent - 136)[..., None]
        source = info['sunTheta'] / math.tau + 0.5
    # Keep an independent, correctly exposed shadow-casting sun. Clip hotspots
    # in the map before computing its illumination and retain the cloud shapes.
    upper = rgb[:h // 2]
    reference = max(0.001, float(np.median(np.max(upper, axis=2))))
    rgb /= reference
    rgb /= np.maximum(1, rgb.max(axis=2, keepdims=True) / 3.5)
    # Blender's environment longitude runs in the opposite direction to the
    # three.js capture. Orient the brightest part of the sky toward the key.
    destination = 0.5 - (math.pi / 2 - azimuth) / math.tau
    rgb = np.roll(rgb, round((destination - source) * w), axis=1)
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :3] = rgb[::-1]
    sky = bpy.data.images.new(f'Poly Haven {key}', w, h, float_buffer=True)
    sky.pixels.foreach_set(rgba.ravel())
    return sky


def lighting(scene, meta, shot):
    preset = shot['light']
    interior = shot['kind'] == 'interior'
    evening = shot.get('sky') == 'evening'
    azimuth = math.radians(shot.get('sunAzimuth', meta['azimuth']))
    elevation = math.radians({'golden': 14, 'day': 34, 'dusk': -5}[preset])
    direction = xyz((math.sin(azimuth) * math.cos(elevation), math.sin(elevation), math.cos(azimuth) * math.cos(elevation)))
    world = bpy.data.worlds.new('Photographic environment')
    scene.world = world
    nodes, links = world.node_tree.nodes, world.node_tree.links
    hdri = nodes.new('ShaderNodeTexEnvironment')
    hdri.image = sky_image(preset, azimuth, evening)
    color = nodes.new('ShaderNodeMixRGB')
    color.blend_type = 'MULTIPLY'
    color.inputs[0].default_value = 1
    color.inputs[2].default_value = {
        'golden': (0.99, 0.98, 1.05, 1), 'day': (0.94, 1, 1.13, 1), 'dusk': (0.50, 0.70, 1.0, 1),
    }[preset]
    links.new(hdri.outputs['Color'], color.inputs[1])

    background = nodes['Background']
    rays = nodes.new('ShaderNodeLightPath')
    gain = nodes.new('ShaderNodeMixRGB')
    fill, visible = {'golden': (0.58, 0.69), 'day': (0.67, 0.81), 'dusk': (0.30, 0.38)}[preset]
    if evening:
        fill, visible = 0.54, 0.71
    if interior:
        fill *= 1.40
        visible *= 0.48
    gain.inputs[1].default_value = (fill, fill, fill, 1)
    gain.inputs[2].default_value = (visible, visible, visible, 1)
    links.new(rays.outputs['Is Camera Ray'], gain.inputs[0])
    links.new(gain.outputs[0], background.inputs['Strength'])
    links.new(color.outputs[0], background.inputs['Color'])

    if preset != 'dusk':
        sun = light(scene, 'Solar key', 'SUN')
        sun.rotation_euler = (-direction).to_track_quat('-Z', 'Y').to_euler()
        sun.data.energy = 2.5 if preset == 'golden' else 3.0
        sun.data.angle = math.radians(0.85 if preset == 'golden' else 2.6)
        sun.data.color = (1.0, 0.77, 0.53) if preset == 'golden' else (1.0, 0.93, 0.84)
        if evening:
            sun.data.energy = 3.3
            sun.data.angle = math.radians(1.15)
            sun.data.color = (1.0, 0.71, 0.46)
        # The world disk and the direct-light angle are independent, so its
        # soft shoulder survives AgX without turning the surrounding sky white.
        if not interior:
            tex = nodes.new('ShaderNodeTexCoord')
            axis = nodes.new('ShaderNodeVectorMath')
            axis.operation = 'DOT_PRODUCT'
            axis.inputs[1].default_value = direction
            links.new(tex.outputs['Generated'], axis.inputs[0])
            disk = nodes.new('ShaderNodeMapRange')
            disk.interpolation_type = 'SMOOTHERSTEP'
            disk.inputs['From Min'].default_value = math.cos(math.radians(0.42))
            disk.inputs['From Max'].default_value = math.cos(math.radians(0.23))
            links.new(axis.outputs['Value'], disk.inputs['Value'])
            mask = nodes.new('ShaderNodeMath')
            mask.operation = 'MULTIPLY'
            links.new(disk.outputs[0], mask.inputs[0])
            links.new(rays.outputs['Is Camera Ray'], mask.inputs[1])
            add = nodes.new('ShaderNodeMixRGB')
            add.blend_type = 'ADD'
            add.inputs[2].default_value = (10.0, 6.5, 3.0, 1)
            links.new(mask.outputs[0], add.inputs[0])
            links.new(color.outputs[0], add.inputs[1])
            links.new(add.outputs[0], background.inputs['Color'])

    if interior:
        for opening in meta['openings']:
            position, inward = opening['position'], xyz(opening['inward'])
            portal = light(scene, 'Window portal', 'AREA', position)
            portal.data.cycles.is_portal = True
            portal.data.shape = 'RECTANGLE'
            portal.data.size = opening['width']
            portal.data.size_y = opening['height']
            portal.rotation_euler = inward.to_track_quat('-Z', 'Y').to_euler()
            if preset != 'dusk':
                fill = light(scene, 'Daylight through glazing', 'AREA', position)
                fill.location += inward * 0.16
                fill.rotation_euler = (inward + Vector((0, 0, -0.26))).to_track_quat('-Z', 'Y').to_euler()
                fill.data.shape = 'RECTANGLE'
                fill.data.size = opening['width'] * 0.85
                fill.data.size_y = opening['height'] * 0.85
                fill.data.energy = min(105, opening['width'] * opening['height'] * 15)
                fill.data.color = (1.0, 0.89, 0.74) if preset == 'golden' else (0.89, 0.94, 1.0)
        if preset != 'dusk':
            window_exposure(scene, meta['openings'], -1.15)
    if preset == 'dusk' or evening:
        for lamp in meta['lamps']:
            spot = 'target' in lamp
            obj = light(scene, 'Practical', 'SPOT' if spot else 'POINT', lamp['position'])
            obj.data.color = lamp['color']
            obj.data.energy = lamp['intensity'] * (5 if evening else 15)
            obj.data.shadow_soft_size = 0.085 if spot else 0.18
            if spot:
                obj.data.spot_size = lamp['angle'] * 2
                obj.data.spot_blend = 0.75
                obj.rotation_euler = (xyz(lamp['target']) - obj.location).to_track_quat('-Z', 'Y').to_euler()
    if preset == 'dusk' and not interior:
        # A broad warm bounce just inside the opening preserves the room's depth
        # when a shade blocks the modeled practical from the camera-facing wall.
        for opening in meta['openings']:
            if opening['width'] < 0.85:
                continue
            direction = xyz(opening['inward'])
            center = xyz(opening['position']) + direction * 0.36
            center.z += opening['height'] * 0.34
            spill = light(scene, 'Interior window bounce', 'AREA')
            spill.location = center
            spill.rotation_euler = (direction + Vector((0, 0, -0.55))).to_track_quat('-Z', 'Y').to_euler()
            spill.data.size = min(0.95, opening['width'] * 0.4)
            spill.data.energy = min(54, opening['width'] * 27)
            spill.data.color = (1.0, 0.77, 0.56)


def texture(name, channel=0):
    suffix = {0: 'color', 1: 'normal', 2: 'arm'}[channel]
    data = (ASSETS / f'tex/{name}.bin').read_bytes()
    lengths = struct.unpack_from('<III', data)
    offset = 12 + sum(lengths[:channel])
    if not lengths[channel]:
        raise ValueError(f'{name} is missing its {suffix} map')
    with Image.open(BytesIO(data[offset:offset + lengths[channel]])) as bitmap:
        w, h = bitmap.size
        pixels = np.asarray(bitmap.convert('RGBA'), dtype=np.float32)[::-1] / 255
    image = bpy.data.images.new(f'{name}-{suffix}', w, h)
    image.colorspace_settings.name = 'sRGB' if channel == 0 else 'Non-Color'
    image.pixels.foreach_set(pixels.ravel())
    return image


def noise(nodes, links, coordinates, scale, detail=2):
    node = nodes.new('ShaderNodeTexNoise')
    node.inputs['Scale'].default_value = scale
    node.inputs['Detail'].default_value = detail
    links.new(coordinates, node.inputs['Vector'])
    return node.outputs['Fac']


def mix_color(nodes, links, factor, first, second, mode='MIX'):
    node = nodes.new('ShaderNodeMixRGB')
    node.blend_type = mode
    for index, value in enumerate((factor, first, second)):
        if hasattr(value, 'node'):
            links.new(value, node.inputs[index])
        else:
            node.inputs[index].default_value = value
    return node.outputs[0]


def ground_material(is_desert):
    # Independent scales and offsets prevent a readable repeat in the scanned ground.
    mat = bpy.data.materials.new('Scanned terrain blend')
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = 0.92
    pos = nodes.new('ShaderNodeNewGeometry').outputs['Position']

    def scan(key, metres, angle, offset, channel=0):
        rotate = nodes.new('ShaderNodeVectorRotate')
        rotate.rotation_type = 'Z_AXIS'
        rotate.inputs['Angle'].default_value = angle
        links.new(pos, rotate.inputs['Vector'])
        mapping = nodes.new('ShaderNodeVectorMath')
        mapping.operation = 'MULTIPLY_ADD'
        mapping.inputs[1].default_value = (1 / metres,) * 3
        mapping.inputs[2].default_value = offset
        links.new(rotate.outputs[0], mapping.inputs[0])
        node = nodes.new('ShaderNodeTexImage')
        node.image = texture(key, channel)
        node.projection = 'BOX'
        node.projection_blend = 0.25
        links.new(mapping.outputs[0], node.inputs['Vector'])
        return node.outputs['Color']

    a = 'desert_ground' if is_desert else 'coastal_dry'
    b = 'sandy_gravel' if is_desert else 'coastal_turf'
    first = scan(a, 3.4, 0.40, (0.3, 0.7, 0))
    second = scan(b, 4.75, -0.19, (0.7, 0.2, 0))
    macro = noise(nodes, links, pos, 0.13)
    contrast = nodes.new('ShaderNodeMapRange')
    contrast.inputs['From Min'].default_value = 0.27
    contrast.inputs['From Max'].default_value = 0.73
    links.new(macro, contrast.inputs['Value'])
    ground = mix_color(nodes, links, contrast.outputs[0], first, second)
    if not is_desert:
        leaves = scan('forest_ground', 3.05, 0.14, (0.4, 0.7, 0))
        islands = nodes.new('ShaderNodeMapRange')
        islands.inputs['From Min'].default_value = 0.49
        islands.inputs['From Max'].default_value = 0.70
        links.new(noise(nodes, links, pos, 0.4), islands.inputs['Value'])
        ground = mix_color(nodes, links, islands.outputs[0], ground, leaves)
    rock = scan('coastal_rock', 6.4, 0.13, (0.1, 0.5, 0))
    geom = nodes.new('ShaderNodeNewGeometry')
    separate = nodes.new('ShaderNodeSeparateXYZ')
    links.new(geom.outputs['Normal'], separate.inputs[0])
    slope = nodes.new('ShaderNodeMapRange')
    slope.inputs['From Min'].default_value = 0.55
    slope.inputs['From Max'].default_value = 0.88
    slope.inputs['To Min'].default_value = 0.86
    slope.inputs['To Max'].default_value = 0.0
    links.new(separate.outputs['Z'], slope.inputs['Value'])
    links.new(mix_color(nodes, links, slope.outputs[0], ground, rock), shader.inputs['Base Color'])
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Distance'].default_value = 0.05
    bump.inputs['Strength'].default_value = 0.28
    links.new(noise(nodes, links, pos, 18, 3), bump.inputs['Height'])
    links.new(bump.outputs[0], shader.inputs['Normal'])
    return mat


def scatter_groundcover(scene, pose, is_desert):
    """Extend the existing scanned tufts across natural foreground only."""
    sources = {}
    for obj in scene.objects:
        if obj.type != 'MESH':
            continue
        node = obj
        while node:
            name = node.name.lower()
            if name.startswith(('scatter:grass_clump_', 'grassplumes')):
                sources.setdefault(name.split('.')[0], obj)
                break
            node = node.parent
    if not sources:
        return 0
    depsgraph = bpy.context.evaluated_depsgraph_get()
    camera = xyz(pose['position'])
    forward = xyz(pose['target']) - camera
    forward.z = 0
    forward.normalize()
    right = forward.cross(Vector((0, 0, 1)))
    rng = random.Random(174)
    instances = []
    prototypes = list(sources.items())
    for _ in range(320 if is_desert else 420):
        depth = 1.9 + rng.random() ** 1.08 * 24
        across = (rng.random() - 0.5) * depth * 1.6
        # Bare channels weave between clumps with high density at the edges.
        patch = math.sin(across * 0.91 + depth * 0.56) + math.sin(depth * 1.7 - across * 0.34)
        if patch < rng.uniform(-0.7, 0.75) or (abs(across) < depth * 0.15 and rng.random() < 0.67):
            continue
        point = camera + forward * depth + right * across
        hit, point, normal, _, obj, _ = scene.ray_cast(depsgraph, Vector((point.x, point.y, 26)), Vector((0, 0, -1)), distance=80)
        if not hit or not obj.name.lower().startswith(('terrain', 'coastal terrain', 'coastal slopes')) or normal.z < 0.65:
            continue
        key, source = rng.choice(prototypes)
        if len(prototypes) > 1 and key.startswith('grassplumes') and rng.random() > 0.24:
            continue
        height = rng.uniform(0.10, 0.32) if is_desert else rng.uniform(0.14, 0.42)
        scale = height / max(source.dimensions.z, 0.06)
        instance = bpy.data.objects.new('Foreground grass', source.data)
        instance.location = point - Vector((0, 0, 0.025))
        instance.rotation_euler = source.matrix_world.to_euler()
        instance.rotation_euler.z += rng.uniform(-math.pi, math.pi)
        instance.scale = source.matrix_world.to_scale() * scale
        instances.append(instance)
    for instance in instances:
        scene.collection.objects.link(instance)
    return len(instances)


def apply_materials(scene, is_desert, preset):
    terrain = ground_material(is_desert)
    for obj in scene.objects:
        name = obj.name.lower()
        if obj.type != 'MESH':
            continue
        if name.startswith(('terrain', 'coastal terrain', 'coastal slopes')):
            obj.data.materials.clear()
            obj.data.materials.append(terrain)
            # Sub-centimetre profile relief keeps the silhouette of close terrain
            # natural. Leave the authored site grades and built foundations intact.
            relief = bpy.data.textures.get('Terrain relief') or bpy.data.textures.new('Terrain relief', 'CLOUDS')
            relief.noise_scale = 0.72
            modifier = obj.modifiers.new('Ground microrelief', 'DISPLACE')
            modifier.texture = relief
            modifier.texture_coords = 'GLOBAL'
            modifier.strength = 0.035
        if 'contact shade' in name:
            obj.hide_render = True

    for mat in bpy.data.materials:
        if not mat.node_tree:
            continue
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        shader = next((node for node in nodes if node.type == 'BSDF_PRINCIPLED'), None)
        output = next((node for node in nodes if node.type == 'OUTPUT_MATERIAL'), None)
        if not shader or not output:
            continue
        name = mat.name.lower()
        if shader.inputs['Transmission Weight'].default_value > 0.6 and 'fabric' not in name:
            thin_glass(nodes, links, output.inputs['Surface'], shader)
        elif shader.inputs['Alpha'].is_linked and any(word in name for word in (
                'leaf', 'leave', 'foliage', 'grass', 'coastal:', 'canopy', 'forest', 'billboard', 'rosemary', 'lavender')):
            foliage(nodes, links, output.inputs['Surface'], shader, 'billboard' in name or 'forest' in name)
        elif name.startswith(('wallint', 'stucco', 'limewash', 'ceiling', 'batten', 'siding', 'exterior:')):
            pos = nodes.new('ShaderNodeNewGeometry').outputs['Position']
            bump = nodes.new('ShaderNodeBump')
            bump.inputs['Distance'].default_value = 0.0028
            bump.inputs['Strength'].default_value = 0.19
            links.new(noise(nodes, links, pos, 100), bump.inputs['Height'])
            normal = shader.inputs['Normal']
            if normal.is_linked:
                links.new(normal.links[0].from_socket, bump.inputs['Normal'])
            links.new(bump.outputs[0], normal)
        if name.startswith(('glow', 'lampshade')) and preset == 'dusk':
            shader.inputs['Emission Strength'].default_value = 2.0 if name.startswith('glow') else 0.45
        if name.startswith(('linen', 'fabric', 'sofafabric', 'rug')):
            if shader.inputs['Sheen Weight'].default_value == 0:
                shader.inputs['Sheen Weight'].default_value = 0.22
            shader.inputs['Sheen Roughness'].default_value = 0.74

# Thin glazing and two-sided leaf shading adapted from Variant A tools/cycles/render.py.
def thin_glass(nodes, links, surface, shader):
    # The app models windows as single faces. A thin, parallel pane sends the
    # transmitted ray straight through, while retaining dielectric Fresnel reflections.
    # The glTF volume assumes a closed solid. A single face otherwise applies
    # its absorption past the pane, tinting the entire room behind it.
    for link in list(surface.node.inputs['Volume'].links):
        links.remove(link)
    clear = nodes.new("ShaderNodeBsdfTransparent")
    clear.inputs["Color"].default_value = (0.975, 0.987, 0.98, 1)
    glossy = nodes.new("ShaderNodeBsdfAnisotropic")
    link_input(links, shader.inputs["Roughness"], glossy.inputs["Roughness"])
    facing = nodes.new("ShaderNodeLayerWeight")
    facing.inputs["Blend"].default_value = 0.5
    edge = nodes.new("ShaderNodeMath")
    edge.operation = "POWER"
    edge.inputs[1].default_value = 5
    links.new(facing.outputs["Facing"], edge.inputs[0])
    # Schlick reflectance on either side of the pane, with both air/glass interfaces.
    fresnel = nodes.new("ShaderNodeMath")
    fresnel.operation = "MULTIPLY_ADD"
    fresnel.inputs[1].default_value = 0.92
    fresnel.inputs[2].default_value = 0.08
    links.new(edge.outputs[0], fresnel.inputs[0])
    mix = nodes.new("ShaderNodeMixShader")
    links.new(fresnel.outputs[0], mix.inputs[0])
    links.new(clear.outputs[0], mix.inputs[1])
    links.new(glossy.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], surface)



def foliage(nodes, links, surface, shader, distant=False):
    translucent = nodes.new("ShaderNodeBsdfTranslucent")
    base = shader.inputs["Base Color"]
    link_input(links, base, translucent.inputs["Color"])
    link_input(links, shader.inputs["Normal"], translucent.inputs["Normal"])
    shader.inputs["Specular IOR Level"].default_value = 0.27
    if distant:
        # The card already carries the tree bake's soft fill. Relight the crown while retaining a little of that fill.
        link_input(links, base, shader.inputs["Emission Color"])
        shader.inputs["Emission Strength"].default_value = 0.10
    weight = nodes.new("ShaderNodeMath")
    weight.operation = "MULTIPLY"
    weight.inputs[1].default_value = 0.20 if distant else 0.33
    link_input(links, shader.inputs["Alpha"], weight.inputs[0])
    leaf = nodes.new("ShaderNodeMixShader")
    links.new(weight.outputs[0], leaf.inputs[0])
    links.new(shader.outputs[0], leaf.inputs[1])
    links.new(translucent.outputs[0], leaf.inputs[2])
    links.new(leaf.outputs[0], surface)



