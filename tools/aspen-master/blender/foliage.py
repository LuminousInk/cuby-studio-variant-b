"""Geometry Nodes scatter at the exported hillside scrub anchors."""

import math
from random import Random

import bpy
from mathutils import Vector


def plant_material(name, color, leaf):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = 0.82
    if leaf:
        shader.inputs["Subsurface Weight"].default_value = 0.09
        shader.inputs["Subsurface Radius"].default_value = (0.003, 0.005, 0.002)
    return material


def plant_mesh(name, species, rng, materials):
    vertices, faces, indices = [], [], []

    def add(points, polygons, material_index):
        start = len(vertices)
        vertices.extend(points)
        faces.extend(tuple(start + i for i in polygon) for polygon in polygons)
        indices.extend([material_index] * len(polygons))

    def stem(base, tip, width):
        direction = (tip - base).normalized()
        axis = direction.cross(Vector((0, 0, 1)))
        if axis.length < 0.01:
            axis = direction.cross(Vector((1, 0, 0)))
        axis.normalize()
        side = direction.cross(axis)
        ring = (axis, side, -axis, -side)
        points = [base + vector * width for vector in ring]
        points.extend(tip + vector * (width * 0.36) for vector in ring)
        add(points, ((0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)), 0)

    def blade(base, direction, span, width, lift, material_index):
        side = direction.cross(Vector((0, 0, 1))).normalized() * width
        middle = base + direction * (span * 0.46)
        ridge = middle + Vector((0, 0, width * 0.48))
        tip = base + direction * span + Vector((0, 0, lift))
        add((base, middle + side, ridge, middle - side, tip),
            ((0, 2, 1), (0, 3, 2), (1, 2, 4), (2, 3, 4)), material_index)

    if species == "bunchgrass":
        for _ in range(rng.randint(80, 110)):
            angle = rng.uniform(0, math.tau)
            radial = Vector((math.cos(angle), math.sin(angle), 0))
            base = radial * rng.uniform(0, 0.20)
            direction = (radial * rng.uniform(0.30, 0.85) + Vector((0, 0, 1))).normalized()
            blade(base, direction, rng.uniform(0.30, 1.16), rng.uniform(0.013, 0.027),
                  rng.uniform(-0.36, -0.08), rng.choice((1, 3, 4, 4)))
    else:
        sage = species == "coastal sage"
        for branch in range(rng.randint(20, 28)):
            angle = branch * 2.399963 + rng.uniform(-0.3, 0.3)
            radial = Vector((math.cos(angle), math.sin(angle), 0))
            tip = radial * rng.uniform(0.28, 0.91)
            tip.z = rng.uniform(0.32, 1.10) - tip.length * 0.24
            base = radial * rng.uniform(0.01, 0.14)
            fork = base.lerp(tip, 0.56) + Vector((0, 0, 0.04))
            stem(base, fork, 0.018)
            stem(fork, tip, 0.010)
            for _ in range(4):
                bud = tip + Vector((rng.uniform(-0.19, 0.19), rng.uniform(-0.19, 0.19),
                                    rng.uniform(-0.10, 0.19)))
                stem(fork, bud, 0.005)
                for leaf in range(12):
                    start = fork.lerp(bud, 0.31 + leaf * 0.06)
                    turn = rng.uniform(0, math.tau)
                    direction = Vector((math.cos(turn), math.sin(turn), rng.uniform(-0.1, 0.8))).normalized()
                    palette = (1, 1, 2, 2, 3) if sage else (1, 3, 3, 4)
                    blade(start, direction, rng.uniform(0.09, 0.17), rng.uniform(0.015, 0.032),
                          rng.uniform(-0.025, 0.025), rng.choice(palette))
                if not sage:
                    for _ in range(4):
                        delta = Vector((rng.uniform(-0.07, 0.07), rng.uniform(-0.07, 0.07),
                                        rng.uniform(0.02, 0.10)))
                        blade(bud + delta, delta.normalized(), 0.065, 0.024, 0.006, 4)

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    for material in materials:
        mesh.materials.append(material)
    mesh.polygons.foreach_set("material_index", indices)
    return mesh


def replace_scrub_cards():
    group = bpy.data.objects["hillside chaparral and sage"]
    cards = tuple(obj for obj in group.children if obj.type == "MESH")
    if not cards or any(not obj.data.materials[0].name.startswith("coastal scrub cards") for obj in cards):
        raise RuntimeError("Aspen hillside scrub card group is missing or has changed")

    rng = Random(4249)
    palette = (
        plant_material("Scrub woody stems", (0.13, 0.080, 0.044), False),
        plant_material("Scrub olive leaves", (0.15, 0.21, 0.071), True),
        plant_material("Scrub grey-green sage", (0.29, 0.34, 0.19), True),
        plant_material("Scrub young leaves", (0.22, 0.28, 0.09), True),
        plant_material("Scrub straw and flower heads", (0.44, 0.34, 0.16), True),
    )
    prototypes = bpy.data.collections.new("Aspen scrub prototypes")
    species = ("coastal sage", "coastal sage", "buckwheat", "bunchgrass")
    for index in range(12):
        kind = species[index % len(species)]
        name = f"{index:02d} {kind}"
        prototypes.objects.link(bpy.data.objects.new(name, plant_mesh(name, kind, rng, palette)))

    transforms = [obj.matrix_world.copy() for obj in cards]
    point_mesh = bpy.data.meshes.new("Aspen exported scrub anchors")
    point_mesh.from_pydata([matrix.translation for matrix in transforms], [], [])
    point_mesh.update()
    point_obj = bpy.data.objects.new("Aspen hillside scrub scatter", point_mesh)
    bpy.context.scene.collection.objects.link(point_obj)
    variant = point_mesh.attributes.new("plant_variant", "INT", "POINT")
    scale = point_mesh.attributes.new("plant_scale", "FLOAT_VECTOR", "POINT")
    rotation = point_mesh.attributes.new("plant_rotation", "FLOAT_VECTOR", "POINT")
    for index, matrix in enumerate(transforms):
        variant.data[index].value = rng.randrange(len(prototypes.objects))
        scale.data[index].vector = matrix.to_scale() * rng.uniform(0.92, 1.15)
        rotation.data[index].vector = (0, 0, matrix.to_euler().z + rng.uniform(-0.4, 0.4))

    modifier = point_obj.modifiers.new("Mixed coastal scrub", "NODES")
    tree = bpy.data.node_groups.new("Aspen scrub at GLB anchors", "GeometryNodeTree")
    modifier.node_group = tree
    for direction in ("INPUT", "OUTPUT"):
        tree.interface.new_socket(name="Geometry", in_out=direction, socket_type="NodeSocketGeometry")
    nodes, links = tree.nodes, tree.links
    source = nodes.new("NodeGroupInput")
    result = nodes.new("NodeGroupOutput")
    plants = nodes.new("GeometryNodeCollectionInfo")
    plants.inputs["Collection"].default_value = prototypes
    plants.inputs["Separate Children"].default_value = True
    plants.inputs["Reset Children"].default_value = True
    instances = nodes.new("GeometryNodeInstanceOnPoints")
    instances.inputs["Pick Instance"].default_value = True
    links.new(source.outputs["Geometry"], instances.inputs["Points"])
    links.new(plants.outputs["Instances"], instances.inputs["Instance"])
    for kind, name, socket in (
        ("INT", "plant_variant", "Instance Index"),
        ("FLOAT_VECTOR", "plant_scale", "Scale"),
        ("FLOAT_VECTOR", "plant_rotation", "Rotation"),
    ):
        attr = nodes.new("GeometryNodeInputNamedAttribute")
        attr.data_type = kind
        attr.inputs["Name"].default_value = name
        links.new(attr.outputs["Attribute"], instances.inputs[socket])
    links.new(instances.outputs["Instances"], result.inputs["Geometry"])

    for card in cards:
        bpy.data.objects.remove(card, do_unlink=True)
    print("FOLIAGE replaced anchors", len(cards), "prototype variants", len(prototypes.objects))
