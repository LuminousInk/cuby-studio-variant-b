"""Instanced garden planting and terrain for the offline image set."""
import math
import random
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

from look import mix_color, noise, texture


GROUND = ('terrain', 'coastal terrain', 'coastal slopes')
GARDEN_WALKS = {
    'woodland-modern': [(-15, 11.6), (-12.4, 15.5), (-9.3, 19.3), (-7.5, 24), (-4.5, 30.5)],
    'modern-farmhouse': [(2.4, 13.8), (0.2, 15.2), (-4.8, 17.1), (-9.8, 21.8), (-15.5, 26.5)],
    'aspen': [(-5.58, 17.06), (-7.0, 20.8), (-10.6, 23.9), (-13.1, 28.5), (-20.2, 33.9)],
}


FOREGROUND_BEDS = {
    'woodland-modern': [(-4, 23), (-10.5, 23), (-4.8, 17.5), (-13, 16.5), (10.7, 19), (14, 18)],
    'modern-farmhouse': [(-13.2, 19), (-9.5, 16), (-6.9, 21), (6.8, 17), (14.2, 17)],
    'aspen': [(-16, 26), (-10.2, 26), (-20, 27), (-5, 25), (-4, 21), (12, 23), (9, 25)],
    'desert-694': [(-6.3, 14), (-5, 11), (-11, 13), (4.6, 12), (10.7, 12)],
    'desert-1118': [(-0.7, 20), (-7.2, 21), (4.7, 20), (8.5, 17), (11.5, 20)],
}


def surface(scene, name, points, faces, material, smooth=False):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    mesh.materials.append(material)
    if smooth:
        mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    return obj


class Scans:
    """Normalized mesh prototypes, shared by all linked objects of a variety."""

    def __init__(self, scene, directory):
        self.scene = scene
        self.directory = Path(directory)
        self.meshes = {}

    def prototype(self, key):
        if key in self.meshes:
            return self.meshes[key]
        stem, _, edition = key.partition('/')
        old = set(self.scene.objects)
        bpy.app.debug_value = 1
        try:
            bpy.ops.import_scene.gltf(filepath=str(self.directory / f'{stem}.glb'))
        finally:
            bpy.app.debug_value = 0
        imported = sorted(set(self.scene.objects) - old, key=lambda obj: obj.name)
        roots = [obj for obj in imported if obj.parent is None]
        if edition:
            roots = [next(obj for obj in roots if edition in obj.name.lower())]
        elif stem.startswith(('shrub_', 'rock_')):
            roots = roots[:1]
        chosen = [obj for root in roots for obj in (root, *root.children_recursive) if obj.type == 'MESH']
        coords = [obj.matrix_world @ Vector(corner) for obj in chosen for corner in obj.bound_box]
        minima = [min(point[i] for point in coords) for i in range(3)]
        maxima = [max(point[i] for point in coords) for i in range(3)]
        center = Vector(((minima[0] + maxima[0]) / 2, (minima[1] + maxima[1]) / 2, minima[2]))
        normalize = Matrix.Scale(1 / max(0.01, maxima[2] - minima[2]), 4) @ Matrix.Translation(-center)
        prototype = [(obj.data, normalize @ obj.matrix_world) for obj in chosen]
        for obj in imported:
            bpy.data.objects.remove(obj, do_unlink=True)
        self.meshes[key] = prototype
        return prototype

    def plant(self, key, location, height, azimuth, spread=1, shadow=True):
        size = Matrix.Diagonal((height * spread, height * spread, height, 1))
        matrix = Matrix.Translation(location) @ Matrix.Rotation(azimuth, 4, 'Z') @ size
        for mesh, local in self.prototype(key):
            obj = bpy.data.objects.new(key, mesh)
            self.scene.collection.objects.link(obj)
            obj.matrix_world = matrix @ local
            obj.visible_shadow = shadow


def ray_ground(scene, depsgraph, x, y, upper=24):
    hit, point, normal, _, obj, _ = scene.ray_cast(depsgraph, Vector((x, y, upper)), Vector((0, 0, -1)), distance=105)
    if hit and obj.name.lower().startswith(GROUND):
        return point, normal
    return None, None


def path_segments(paths):
    return [(Vector((a[0], -a[1])), Vector((b[0], -b[1])), path['width'] / 2)
            for path in paths for a, b in zip(path['pts'], path['pts'][1:])]


def contains(poly, x, z):
    inside = False
    for (ax, az), (bx, bz) in zip(poly, [*poly[1:], poly[0]]):
        if (az > z) != (bz > z) and x < ax + (bx - ax) * (z - az) / (bz - az):
            inside = not inside
    return inside


def distance_to_segment(point, a, b):
    ab = b - a
    return (point - a - ab * max(0, min(1, (point - a).dot(ab) / max(ab.length_squared, 0.0001)))).length


def scan_material(name, key, dark=1):
    mat = bpy.data.materials.new(name)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = nodes['Principled BSDF']
    shader.inputs['Roughness'].default_value = 0.88
    pos = nodes.new('ShaderNodeNewGeometry').outputs['Position']
    mapping = nodes.new('ShaderNodeVectorMath')
    mapping.operation = 'SCALE'
    mapping.inputs['Scale'].default_value = 1.4
    links.new(pos, mapping.inputs[0])
    color = nodes.new('ShaderNodeTexImage')
    color.image = texture(key)
    color.projection = 'BOX'
    color.projection_blend = 0.22
    links.new(mapping.outputs['Vector'], color.inputs['Vector'])
    links.new(mix_color(nodes, links, dark, color.outputs['Color'], (0.59, 0.49, 0.38, 1), 'MULTIPLY'),
              shader.inputs['Base Color'])
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.30
    bump.inputs['Distance'].default_value = 0.024
    links.new(noise(nodes, links, pos, 29, 3), bump.inputs['Height'])
    links.new(bump.outputs[0], shader.inputs['Normal'])
    return mat


def garden_walk(scene, points, width):
    """Fit a smooth gravel ribbon to the existing grade and leave hardscape intact."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    points = [Vector((x, -z)) for x, z in points]
    sections = []
    for i, (p1, p2) in enumerate(zip(points, points[1:])):
        p0, p3 = points[max(0, i - 1)], points[min(len(points) - 1, i + 2)]
        count = max(2, math.ceil((p2 - p1).length / 0.22))
        for index in range(count + (i == len(points) - 2)):
            t = index / count
            a = p2 - p0
            b = 2 * p0 - 5 * p1 + 4 * p2 - p3
            c = 3 * (p1 - p2) - p0 + p3
            center = p1 + 0.5 * t * (a + t * (b + t * c))
            tangent = (a + t * (2 * b + 3 * t * c)).normalized()
            side = Vector((-tangent.y, tangent.x))
            section = []
            for across in (-1, -0.5, 0, 0.5, 1):
                x, y = center + side * (across * width / 2 + 0.045 * math.sin(center.x * 2.2))
                point, normal = ray_ground(scene, depsgraph, x, y)
                if point is None or normal.z < 0.73:
                    break
                point.z += 0.043 + 0.022 * (1 - across ** 2)
                section.append(point)
            sections.append(section if len(section) == 5 else [])
    vertices, quads = [], []
    previous = None
    for row in sections:
        if not row:
            previous = None
            continue
        index = len(vertices)
        vertices.extend(row)
        if previous is not None:
            quads.extend((previous + i, previous + i + 1, index + i + 1, index + i) for i in range(4))
        previous = index
    if quads:
        surface(scene, 'Decomposed granite garden walk', vertices, quads,
                scan_material('Decomposed granite', 'sandy_gravel', 0.48), True)


def grade_beds(scene, centers, paths, desert):
    """Shape low planting shoulders along the garden approaches."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    material = scan_material('Planting soil', 'desert_ground' if desert else 'forest_ground', 0.27)
    beds = []
    for i, (x, z) in enumerate(centers):
        center = Vector((x, -z))
        rad = 1.12 + 0.27 * (i % 4)
        if any(distance_to_segment(center, a, b) - width < rad for a, b, width in paths):
            continue
        points, faces = [], []
        count = 20
        for row in range(6):
            r = max(0.02, row / 5)
            for col in range(count):
                angle = col / count * math.tau
                edge = 1 + 0.12 * math.sin(3 * angle + i)
                u = x + math.cos(angle) * rad * r * edge
                v = -z + math.sin(angle) * rad * 0.68 * r * edge
                point, normal = ray_ground(scene, depsgraph, u, v)
                if point is not None and normal.z > 0.75:
                    point.z += (0.27 + 0.035 * (i % 3)) * (1 - r * r) ** 1.25 - 0.048
                    points.append(point)
                else:
                    points.append(None)
                if row:
                    previous = (row - 1) * count
                    current = row * count
                    nxt = (col + 1) % count
                    faces.append((previous + col, current + col, current + nxt, previous + nxt))
        if all(point is not None for point in points):
            faces.append(tuple(reversed(range(count))))
            beds.append((points, faces))
    for points, faces in beds:
        surface(scene, 'Terrain planting shoulder', points, faces, material, True)


def backdrop(scene, site, scans):
    """Wooded coastal shoulders with overlapping, irregular ridgelines."""
    if not site.get('slope'):
        return
    downhill = math.radians(site['slope']['toward'])
    shore = Vector((math.sin(downhill), -math.cos(downhill)))
    material = bpy.data.materials.new('Chaparral, dry draws and shaded ravines')
    nodes, links = material.node_tree.nodes, material.node_tree.links
    bsdf = nodes['Principled BSDF']
    pos = nodes.new('ShaderNodeNewGeometry').outputs['Position']
    cover = noise(nodes, links, pos, 0.078, 5)
    cover = mix_color(nodes, links, cover, (0.029, 0.049, 0.020, 1), (0.24, 0.22, 0.105, 1))
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.35
    bump.inputs['Distance'].default_value = 0.60
    links.new(noise(nodes, links, pos, 0.43, 4), bump.inputs['Height'])
    links.new(bump.outputs[0], bsdf.inputs['Normal'])
    instance = nodes.new('ShaderNodeObjectInfo')
    air = (0.145, 0.22, 0.33, 1)
    links.new(mix_color(nodes, links, instance.outputs['Color'], cover, air), bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.91

    rng = random.Random(619)
    tree_sites = []
    for layer, distance in enumerate((125, 224, 365, 570)):
        points = []
        steps, depth = 224, 14
        for row in range(depth + 1):
            t = row / depth
            for col in range(steps):
                angle = math.tau * col / steps
                direction = Vector((math.cos(angle), math.sin(angle)))
                radius = distance * (0.65 + 0.7 * t) + (7 + layer * 9) * math.sin(5 * angle + layer)
                # The open sector near the downhill axis preserves the ocean corridor.
                coast = shore.dot(direction)
                if site.get('ocean'):
                    gate = min(1, max(0, (0.83 - coast + 0.09 * math.sin(7 * angle + layer)) / 0.55))
                else:
                    gate = 1
                shape = 0.50 + 0.25 * math.sin(3 * angle + layer * 1.2) + 0.14 * math.sin(7 * angle - layer)
                shape += 0.070 * math.sin(13 * angle + 0.85 * layer) + 0.035 * math.sin(23 * angle + t * 5)
                crags = 0.008 * math.sin(41 * angle - 2 * t) + 0.014 * math.sin(31 * angle + 6 * t)
                rise = (math.sin(math.pi * t) ** 1.21) * distance * (0.30 * shape + crags) * gate
                point = Vector((radius * direction.x, radius * direction.y, rise - (8 + 11 * coast * coast)))
                points.append(point)
                if layer < 3 and (4 <= row <= 9) and point.z > 7:
                    grove = 0.016 + 0.10 * max(0, math.sin(angle * 7 - layer * 1.4)) ** 3
                    if rng.random() < grove:
                        tree_sites.append((point, rng.uniform(2.2, 5.5), rng.uniform(0, math.tau)))
        faces = [(row * steps + col, (row + 1) * steps + col, (row + 1) * steps + (col + 1) % steps,
                  row * steps + (col + 1) % steps) for row in range(depth) for col in range(steps)]
        ridge = surface(scene, f'Coastal ridge {layer + 1}', points, faces, material, True)
        ridge.visible_shadow = False
        aerial = 0.22 + layer * 0.13
        ridge.color = (aerial, aerial, aerial, 1)
    for index, (point, height, turn) in enumerate(tree_sites):
        key = ('olive', 'pine_small/variant_a', 'oak')[index % 3]
        scans.plant(key, point, height, turn, shadow=False)


def coastal_water(scene):
    sea = next((obj for obj in scene.objects if obj.type == 'MESH' and obj.name.startswith('ocean')), None)
    if sea is None:
        return
    mat = sea.data.materials[0]
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = next(node for node in nodes if node.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (0.017, 0.107, 0.155, 1)
    bsdf.inputs['Roughness'].default_value = 0.19
    bsdf.inputs['IOR'].default_value = 1.333
    pos = nodes.new('ShaderNodeNewGeometry').outputs['Position']
    wave_scale = nodes.new('ShaderNodeVectorMath')
    wave_scale.operation = 'MULTIPLY'
    wave_scale.inputs[1].default_value = (0.32, 2.35, 1)
    links.new(pos, wave_scale.inputs[0])
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Distance'].default_value = 0.060
    bump.inputs['Strength'].default_value = 0.37
    links.new(noise(nodes, links, wave_scale.outputs[0], 1.2, 3), bump.inputs['Height'])
    links.new(bump.outputs[0], bsdf.inputs['Normal'])


def ornament(scene, scans, site, desert, route, foreground):
    rng = random.Random(541)
    depsgraph = bpy.context.evaluated_depsgraph_get()
    trees = [(tree['x'], -tree['z']) for tree in site.get('trees', [])]
    beds = site.get('beds', [])
    choices = (('didelta/variant_a', 0.55, 1.22), ('othonna/variant_a', 0.23, 0.49),
               ('rooibos/variant_b', 0.42, 0.97), ('shrub_c', 0.46, 1.0),
               ('grass_clump_a/tall_b', 0.24, 0.57))
    lush = (('shrub_b', 0.40, 0.83), ('shrub_c', 0.43, 0.91), ('rooibos/variant_b', 0.4, 0.9),
            ('didelta/variant_a', 0.34, 0.71), ('grass_clump_a/tall_b', 0.21, 0.53))
    varieties = choices if desert else lush
    accents = []
    for i in range(94):
        x, y = rng.uniform(-31, 31), rng.uniform(-33, 25)
        radial = math.hypot(x / 1.27, y)
        point2 = Vector((x, y))
        along_path = min((distance_to_segment(point2, a, b) - width for a, b, width in route), default=99)
        if 8 < radial < 30 and along_path > -0.3:
            accents.append((x, y, rng.uniform(0.52, 2.45)))
    for bed in beds:
        poly = bed['poly']
        x = sum(c[0] for c in poly) / len(poly)
        y = -sum(c[1] for c in poly) / len(poly)
        radius = min(2.5, 0.31 * max(math.hypot(px - x, -pz - y) for px, pz in poly) + 0.7)
        accents += [(x, y, radius + bed.get('density', 0.5))]

    locations = [(rng.uniform(-35, 35), rng.uniform(-34, 27)) for _ in range(2180)]
    for x, z in foreground:
        accents.append((x, -z, 3.30))
        locations.extend((x + rng.gauss(0, 1.45), -z + rng.gauss(0, 0.86)) for _ in range(65))
    placements = []
    for x, y in locations:
        radial = math.hypot(x / 1.24, y)
        if radial > 43:
            continue
        point2 = Vector((x, y))
        along_path = min((distance_to_segment(point2, a, b) - width for a, b, width in route), default=99)
        if along_path < 0.13 or any(math.hypot(x - tx, y - ty) < 0.55 for tx, ty in trees):
            continue
        bed = next((bed for bed in beds if contains(bed['poly'], x, -y)), None)
        drift = max((max(0, 1 - math.hypot(x - cx, y - cy) / r) for cx, cy, r in accents), default=0)
        falloff = max(0.1, 1 - radial / 60)
        if rng.random() > (0.23 + 0.89 * drift + 0.36 * bool(bed) + 0.24 * (along_path < 1.2)) * falloff:
            continue
        point, normal = ray_ground(scene, depsgraph, x, y)
        if point is None or normal.z < 0.60:
            continue
        if bed or drift > 0.21 or along_path < 1.25:
            key, low, high = rng.choice(varieties)
        else:
            key, low, high = 'grass_clump_a/tall_b', 0.10, 0.30
        if drift > 0.40 and rng.random() < 0.10:
            key, low, high = 'rock_moss_1', 0.18, 0.47
        point.z -= 0.027
        placements.append((key, point, rng.uniform(low, high), rng.random() * math.tau, rng.uniform(0.86, 1.24)))

    # Wider forest spacing gives the garden an airy edge and screens neighboring roofs.
    for _ in range(47):
        angle = rng.uniform(0, math.tau)
        radius = rng.uniform(27, 76)
        x, y = radius * math.cos(angle), radius * math.sin(angle)
        if any(math.hypot(x - tx, y - ty) < 8.5 for tx, ty in trees):
            continue
        point, normal = ray_ground(scene, depsgraph, x, y, 45)
        if point is None or normal.z < 0.75 or point.z < -9:
            continue
        trees.append((x, y))
        key = rng.choice(('olive', 'oak', 'pine_small/variant_a'))
        placements.append((key, point, rng.uniform(3.0, 7.5), rng.random() * math.tau, 1))
    verge = random.Random(327)
    for center_x, center_z in foreground:
        for _ in range(9):
            x = center_x + verge.uniform(-1.5, 1.5)
            y = -center_z + verge.uniform(-0.86, 0.86)
            point2 = Vector((x, y))
            if any(distance_to_segment(point2, a, b) < width + 0.40 for a, b, width in route):
                continue
            if any((point2 - p.to_2d()).length < 0.32 for _, p, h, _, _ in placements if h > 0.35):
                continue
            point, normal = ray_ground(scene, depsgraph, x, y)
            if point is None or normal.z < 0.72:
                continue
            key, low, high = verge.choice(varieties[:4])
            point.z -= 0.039
            placements.append((key, point, verge.uniform(low, high) * 1.06, verge.random() * math.tau, 1.17))
    for key in sorted({plant[0] for plant in placements}):
        scans.prototype(key)
    for plant in placements:
        scans.plant(*plant)
    return len(placements)


def dress_site(scene, meta, home, desert, scans):
    site = meta.get('site') or {}
    route = path_segments(site.get('paths', []))
    added_walk = GARDEN_WALKS.get(home)
    if added_walk:
        garden_walk(scene, added_walk, 1.12)
        route += path_segments([{'pts': added_walk, 'width': 1.12}])
    foreground = FOREGROUND_BEDS.get(home, [])
    grade_beds(scene, foreground, route, desert)
    gravel = [obj for obj in scene.objects if obj.type == 'MESH' and obj.name.startswith('gravel paths')]
    if gravel:
        material = scan_material('Existing granite walks', 'sandy_gravel', 0.35)
        for obj in gravel:
            obj.data.materials.clear()
            obj.data.materials.append(material)
    coastal_water(scene)
    count = ornament(scene, scans, site, desert, route, foreground)
    backdrop(scene, site, scans)
    return count


def stage_interior(scene, scans, pose):
    """Place small accessories only on visible, unoccupied table or counter surfaces."""
    from look import xyz

    camera = xyz(pose['position'])
    forward = xyz(pose['target']) - camera
    forward.z = 0
    forward.normalize()
    right = forward.cross(Vector((0, 0, 1)))
    down = Vector((0, 0, -1))
    depsgraph = bpy.context.evaluated_depsgraph_get()
    rng = random.Random(74)
    placements = []
    for _ in range(190):
        depth = rng.uniform(1.35, 6.3)
        position = camera + depth * forward + right * depth * rng.uniform(-0.48, 0.48)
        hit, point, normal, _, obj, _ = scene.ray_cast(depsgraph, position, down, distance=1.05)
        if (not hit or normal.z < 0.94 or not 0.49 < camera.z - point.z < 1.03
                or not any(key in obj.name.lower() for key in ('counter', 'coffee_table', 'tabletop'))):
            continue
        if any((point - other).length < 0.40 for _, other, _, _ in placements):
            continue
        supported = True
        for axis in (right, forward):
            for sign in (-1, 1):
                near = position + axis * sign * 0.15
                found, support, _, _, other, _ = scene.ray_cast(depsgraph, near, down, distance=1.05)
                supported &= found and other == obj and abs(support.z - point.z) < 0.015
        view = point + Vector((0, 0, 0.14)) - camera
        occluded, *_ = scene.ray_cast(depsgraph, camera, view.normalized(), distance=view.length - 0.10)
        if not supported or occluded:
            continue
        keys = (('f_stagingBowl', 0.12), ('f_stagingPlant', 0.23), ('f_stagingBook', 0.023))
        key, height = keys[len(placements)]
        placements.append((key, point, height, rng.uniform(-0.35, 0.35)))
        if len(placements) == len(keys):
            break
    for placement in placements:
        scans.plant(*placement)
    return len(placements)
