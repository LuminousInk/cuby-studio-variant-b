"""Sky, solar lighting and bounded participating media for the still scene."""
import math

import bpy

from look import light, mix_color, noise, xyz


def math_node(nodes, links, operation, *values):
    node = nodes.new('ShaderNodeMath')
    node.operation = operation
    for value, socket in zip(values, node.inputs):
        if hasattr(value, 'node'):
            links.new(value, socket)
        else:
            socket.default_value = value
    return node.outputs[0]


def remap(nodes, links, value, lo, hi, bottom=0, top=1, curve='SMOOTHSTEP'):
    node = nodes.new('ShaderNodeMapRange')
    node.interpolation_type = curve
    for key, setting in zip(('From Min', 'From Max', 'To Min', 'To Max'), (lo, hi, bottom, top)):
        node.inputs[key].default_value = setting
    links.new(value, node.inputs['Value'])
    return node.outputs[0]


def direction_dot(nodes, links, direction, axis):
    node = nodes.new('ShaderNodeVectorMath')
    node.operation = 'DOT_PRODUCT'
    links.new(direction, node.inputs[0])
    node.inputs[1].default_value = axis
    return node.outputs['Value']


def atmosphere(scene, shot, azimuth):
    preset = shot['light']
    tuning = shot.get('skyTuning', {})
    dusk = preset == 'dusk'
    interior = shot['kind'] == 'interior'
    elevation = math.radians(shot.get('sunElevation', {'golden': 9, 'day': 29, 'dusk': -4}[preset]))
    direction = xyz((math.sin(azimuth) * math.cos(elevation), math.sin(elevation),
                     math.cos(azimuth) * math.cos(elevation)))
    world = bpy.data.worlds.new('Clear coastal atmosphere')
    scene.world = world
    nodes, links = world.node_tree.nodes, world.node_tree.links

    nishita = nodes.new('ShaderNodeTexSky')
    nishita.sky_type = 'SINGLE_SCATTERING'
    nishita.sun_elevation = max(elevation, math.radians(0.5))
    nishita.sun_rotation = -math.atan2(direction.y, direction.x)
    nishita.sun_disc = False
    nishita.sun_size = math.radians(0.53)
    nishita.altitude = 75
    nishita.air_density = 1.17
    nishita.aerosol_density = 0.78 if preset != 'day' else 0.52
    nishita.ozone_density = 1

    ray = nodes.new('ShaderNodeTexCoord').outputs['Generated']
    z = direction_dot(nodes, links, ray, (0, 0, 1))
    solar = direction_dot(nodes, links, ray, direction)
    facing_sun = remap(nodes, links, solar, 0.06, 0.97)
    if dusk:
        horizon, near_sun, blue = (0.21, 0.115, 0.22, 1), (0.79, 0.195, 0.058, 1), (0.017, 0.047, 0.23, 1)
    elif preset == 'golden':
        horizon, near_sun, blue = (0.46, 0.34, 0.31, 1), (1.07, 0.43, 0.19, 1), (0.013, 0.101, 0.50, 1)
    else:
        horizon, near_sun, blue = (0.36, 0.52, 0.67, 1), (0.87, 0.56, 0.31, 1), (0.014, 0.142, 0.56, 1)
    horizon_color = mix_color(nodes, links, facing_sun, horizon, near_sun)
    blue_ramp_top = tuning.get('blueRampTop', 0.24 if dusk else 0.245)
    height = remap(nodes, links, z, -0.017, blue_ramp_top, curve='LINEAR')
    grade = mix_color(nodes, links, height, horizon_color, blue)
    zenith = remap(nodes, links, z, 0.22, 0.82)
    grade = mix_color(nodes, links, zenith, grade, (0.009, 0.046, 0.21, 1))

    # The authored atmospheric tint remains directional in reflections and windows.
    # Nishita contributes subtler scattering detail and a separate indirect fill.
    physical = mix_color(nodes, links, 1, nishita.outputs[0], (0.020, 0.020, 0.023, 1), 'MULTIPLY')
    visible = mix_color(nodes, links, 0.08 if dusk else 0.13, grade, physical)
    if not dusk:
        # A soft, cool lift keeps the far side of the façade and planting readable.
        bounce = light(scene, 'Diffuse sky bounce', 'SUN')
        bounce.rotation_euler = xyz((-0.32, -0.82, -0.48)).to_track_quat('-Z', 'Y').to_euler()
        bounce.data.energy = tuning.get('bounceEnergy', 0.43 if not interior else 0.14)
        bounce.data.angle = math.radians(35)
        bounce.data.color = (0.68, 0.79, 1.0)
        halo_radius = tuning.get('haloRadius', 13)
        aureole = remap(nodes, links, solar, math.cos(math.radians(halo_radius)), math.cos(math.radians(0.4)))
        visible = mix_color(nodes, links, aureole, visible, (0.74, 0.34, 0.12, 1), 'ADD')
        disk = remap(nodes, links, solar, math.cos(math.radians(0.31)), math.cos(math.radians(0.23)))
        visible = mix_color(nodes, links, disk, visible, (31, 20, 8, 1), 'ADD')
        sun = light(scene, 'Solar key', 'SUN')
        sun.rotation_euler = (-direction).to_track_quat('-Z', 'Y').to_euler()
        low_sun = elevation < math.radians(16)
        sun.data.energy = 4.0 if low_sun else 3.8
        sun.data.angle = math.radians(0.7 if low_sun else 1.15)
        sun.data.color = (1.0, 0.72, 0.47) if low_sun else (1.0, 0.88, 0.72)
    else:
        # The disk has set. Broad, cool twilight illuminates the facades.
        twilight = light(scene, 'Twilight sky fill', 'SUN')
        twilight.rotation_euler = xyz((0.35, -0.48, -0.8)).to_track_quat('-Z', 'Y').to_euler()
        twilight.data.energy = 0.51
        twilight.data.angle = math.radians(22)
        twilight.data.color = (0.55, 0.67, 1.0)

    fill = mix_color(nodes, links, 0.36 if not dusk else 0.10, grade, physical)
    fill_scale = 0.42 if dusk else (0.81 if interior else 0.83)
    fill = mix_color(nodes, links, 1, fill, (fill_scale, fill_scale, fill_scale, 1), 'MULTIPLY')
    gain = 0.46 if interior else {'golden': 0.63, 'day': 0.86, 'dusk': 0.82}[preset]
    gain *= tuning.get('exposureScale', 1)
    visible = mix_color(nodes, links, 1, visible, (gain, gain, gain, 1), 'MULTIPLY')
    rays = nodes.new('ShaderNodeLightPath')
    visible_ray = rays.outputs['Is Camera Ray']
    if not tuning.get('cameraOnlySky'):
        visible_ray = math_node(nodes, links, 'MAXIMUM', visible_ray, rays.outputs['Is Glossy Ray'])
    background = nodes['Background']
    links.new(mix_color(nodes, links, visible_ray, fill, visible), background.inputs['Color'])
    background.inputs['Strength'].default_value = 1
    return direction


def volume_box(scene, label, center, dimensions):
    bpy.ops.mesh.primitive_cube_add(size=2, location=center)
    obj = bpy.context.object
    obj.name = label
    obj.scale = tuple(width / 2 for width in dimensions)
    material = bpy.data.materials.new(label)
    obj.data.materials.append(material)
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.remove(nodes.get('Principled BSDF'))
    return obj, nodes, links


def cloud_layer(scene, shot, sun):
    dusk = shot['light'] == 'dusk'
    threshold = shot.get('skyTuning', {}).get('cloudThreshold', 0.756)
    cloud, nodes, links = volume_box(scene, 'Sculpted cumulus layer', (0, 0, 82), (2280, 2280, 92))
    cloud.visible_diffuse = False
    cloud.visible_shadow = False
    cloud.data.materials[0].cycles.volume_step_rate = 1.6
    position = nodes.new('ShaderNodeNewGeometry').outputs['Position']
    scale = nodes.new('ShaderNodeVectorMath')
    scale.operation = 'MULTIPLY'
    links.new(position, scale.inputs[0])
    scale.inputs[1].default_value = (0.0091, 0.0091, 0.0140)
    body = noise(nodes, links, scale.outputs['Vector'], 1.0, 2.4)
    wisps = noise(nodes, links, scale.outputs['Vector'], 4.6, 2)
    shape = math_node(nodes, links, 'ADD', body, math_node(nodes, links, 'MULTIPLY', wisps, 0.20))
    shade = direction_dot(nodes, links, position, (0, 0, 1))
    base = remap(nodes, links, shade, 36, 59)
    top = remap(nodes, links, shade, 87, 128, 1, 0)
    envelope = math_node(nodes, links, 'MULTIPLY', base, top)
    edge = remap(nodes, links, shape, threshold, threshold + 0.099)
    density = math_node(nodes, links, 'MULTIPLY', edge, envelope)
    toward_light = nodes.new('ShaderNodeVectorMath')
    toward_light.operation = 'ADD'
    toward_light.inputs[1].default_value = tuple(component * 0.125 for component in sun)
    links.new(scale.outputs['Vector'], toward_light.inputs[0])
    extinction = remap(nodes, links, noise(nodes, links, toward_light.outputs[0], 1.0, 2.4), 0.59, 0.70, 1.0, 0.40)
    rim = math_node(nodes, links, 'MULTIPLY', density, extinction)
    volume = nodes.new('ShaderNodeVolumePrincipled')
    links.new(math_node(nodes, links, 'MULTIPLY', density, 0.039), volume.inputs['Density'])
    volume.inputs['Anisotropy'].default_value = 0.36 if dusk else 0.54
    volume.inputs['Color'].default_value = (0.90, 0.91, 1.0, 1)
    volume.inputs['Emission Color'].default_value = (0.23, 0.075, 0.10, 1) if dusk else (0.64, 0.51, 0.37, 1)
    links.new(math_node(nodes, links, 'MULTIPLY', rim, 0.006 if dusk else 0.011),
              volume.inputs['Emission Strength'])
    links.new(volume.outputs[0], nodes['Material Output'].inputs['Volume'])


def ground_haze(scene, preset):
    fog, nodes, links = volume_box(scene, 'Exponential height haze', (0, 0, 7), (345, 345, 38))
    fog.visible_diffuse = False
    fog.visible_shadow = False
    fog.data.materials[0].cycles.volume_step_rate = 2.5
    position = nodes.new('ShaderNodeNewGeometry').outputs['Position']
    height = direction_dot(nodes, links, position, (0, 0, 1))
    height = math_node(nodes, links, 'MAXIMUM', height, 0)
    falloff = math_node(nodes, links, 'MULTIPLY', height, -0.20)
    density = math_node(nodes, links, 'MULTIPLY', math_node(nodes, links, 'EXPONENT', falloff), 0.0018)
    scatter = nodes.new('ShaderNodeVolumeScatter')
    links.new(density, scatter.inputs['Density'])
    scatter.inputs['Anisotropy'].default_value = 0.62
    scatter.inputs['Color'].default_value = (0.74, 0.82, 1, 1) if preset == 'dusk' else (1, 0.91, 0.79, 1)
    links.new(scatter.outputs[0], nodes['Material Output'].inputs['Volume'])
