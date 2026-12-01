"""Offline lighting and material translation for Cuby's existing glTF scene."""
import math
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


def lighting(scene, meta, shot):
    from atmosphere import atmosphere

    preset = shot['light']
    interior = shot['kind'] == 'interior'
    azimuth = math.radians(shot.get('sunAzimuth', meta['azimuth']))
    solar_direction = atmosphere(scene, shot, azimuth)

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
                fill.data.energy = min(55, opening['width'] * opening['height'] * 7)
                fill.data.color = (1.0, 0.89, 0.74) if preset == 'golden' else (0.89, 0.94, 1.0)
        if preset != 'dusk':
            window_exposure(scene, meta['openings'], -0.72)
    if preset == 'dusk' or interior:
        for lamp in meta['lamps']:
            spot = 'target' in lamp
            obj = light(scene, 'Practical', 'SPOT' if spot else 'POINT', lamp['position'])
            obj.data.color = lamp['color']
            obj.data.energy = lamp['intensity'] * (15 if preset == 'dusk' else 3)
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

    return solar_direction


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


def apply_materials(scene, is_desert, preset):
    terrain = ground_material(is_desert)
    for obj in scene.objects:
        name = obj.name.lower()
        if obj.type != 'MESH':
            continue
        if name.split('.')[0] in ('terrain', 'coastal terrain', 'coastal slopes'):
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
        name = mat.name.lower().removeprefix('inside|')
        if shader.inputs['Transmission Weight'].default_value > 0.6 and 'fabric' not in name:
            thin_glass(nodes, links, output.inputs['Surface'], shader)
        elif shader.inputs['Alpha'].is_linked and any(word in name for word in (
                'leaf', 'leave', 'foliage', 'grass', 'coastal:', 'canopy', 'forest', 'billboard', 'rosemary', 'lavender', 'shrub', 'rooibos', 'didelta', 'othonna', 'needles')):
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



