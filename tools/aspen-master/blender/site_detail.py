"""Aspen's shoreline and scanned site materials for the Blender stills."""

import math

import bpy


SEA_LEVEL = -38.5
COAST_BEARING = math.radians(0)
SHORE_BASE = 105.0
SHORE_PHASE = 0.4
SHORE_BENDS = ((12.0, 0.028, 0.0), (6.5, 0.066, -0.8), (2.1, 0.147, 1.2))
OCEAN_EXTENT = 38000
# For 2 m segments the interpolation error is at most 0.044 m, from the
# bound on the shoreline's second derivative. Bias the edge out to sea.
SHORE_EDGE_OFFSET = 0.045


def shoreline(across):
    return (
        SHORE_BASE
        + sum(amplitude * math.sin(across * frequency + SHORE_PHASE + phase)
              for amplitude, frequency, phase in SHORE_BENDS)
        + 38 * -math.expm1(-across * across / 18500)
    )


def add_ocean(to_blender, seconds):
    sin_bearing, cos_bearing = math.sin(COAST_BEARING), math.cos(COAST_BEARING)

    def coast_point(across, along):
        return to_blender(
            cos_bearing * across + sin_bearing * along,
            SEA_LEVEL,
            -sin_bearing * across + cos_bearing * along,
        )

    # A segmented landward edge follows the actual shoreline, not the app's
    # hidden ocean mesh origin (67 m). Keep the quads facing up after conversion.
    vertices = []
    faces = []
    for index, across in enumerate(range(-OCEAN_EXTENT, OCEAN_EXTENT + 1, 2)):
        vertices.extend((
            coast_point(across, shoreline(across) + SHORE_EDGE_OFFSET),
            coast_point(across, OCEAN_EXTENT),
        ))
        if index:
            i = 2 * index
            faces.append((i - 2, i - 1, i + 1, i))
    imported_ocean = bpy.data.objects.get("ocean")
    if imported_ocean is not None:
        bpy.data.objects.remove(imported_ocean, do_unlink=True)
    mesh = bpy.data.meshes.new("Aspen offshore surface")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    sea = bpy.data.objects.new("Aspen Ocean", mesh)
    bpy.context.scene.collection.objects.link(sea)

    material = bpy.data.materials.new("Aspen deep teal seawater")
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (0.012, 0.060, 0.074, 1)
    shader.inputs["Roughness"].default_value = 0.05
    shader.inputs["IOR"].default_value = 1.333
    shader.inputs["Specular IOR Level"].default_value = 0.5
    coordinates = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (0.09, 0.31, 0.09)
    mapping.inputs["Rotation"].default_value[2] = math.radians(17)
    mapping.inputs["Location"].default_value = (seconds * 0.055, -seconds * 0.14, 0)
    links.new(coordinates.outputs["Object"], mapping.inputs["Vector"])
    waves = nodes.new("ShaderNodeTexNoise")
    waves.inputs["Scale"].default_value = 1.0
    waves.inputs["Detail"].default_value = 2.0
    waves.inputs["Roughness"].default_value = 0.55
    links.new(mapping.outputs["Vector"], waves.inputs["Vector"])
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.32
    bump.inputs["Distance"].default_value = 0.16
    links.new(waves.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], shader.inputs["Normal"])

    # At grazing angles the sky reflection dominates. Retain a little of
    # the water-body color, as the live shader does when it mixes Fresnel.
    water_body = nodes.new("ShaderNodeBsdfDiffuse")
    water_body.inputs["Color"].default_value = (0.015, 0.070, 0.087, 1)
    links.new(bump.outputs["Normal"], water_body.inputs["Normal"])
    mix = nodes.new("ShaderNodeMixShader")
    mix.inputs[0].default_value = 0.23
    links.new(shader.outputs["BSDF"], mix.inputs[1])
    links.new(water_body.outputs["BSDF"], mix.inputs[2])
    links.new(mix.outputs["Shader"], nodes["Material Output"].inputs["Surface"])
    sea.data.materials.append(material)
    print("OCEAN shoreline vertices", len(vertices) // 2, "sea level", SEA_LEVEL)


def apply_scan(material, pbr_root, asset, size, color_strength, normal_strength):
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")
    uv = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeVectorMath")
    mapping.operation = "SCALE"
    mapping.inputs["Scale"].default_value = 1 / size
    links.new(uv.outputs["UV"], mapping.inputs[0])

    textures = {}
    for channel in ("Color", "Roughness", "NormalGL"):
        texture = nodes.new("ShaderNodeTexImage")
        texture.label = f"{asset} {channel}"
        texture.image = bpy.data.images.load(
            str(pbr_root / asset / f"{asset}_1K-JPG_{channel}.jpg"), check_existing=True
        )
        if channel != "Color":
            texture.image.colorspace_settings.name = "Non-Color"
        links.new(mapping.outputs["Vector"], texture.inputs["Vector"])
        textures[channel] = texture.outputs["Color"]

    base = shader.inputs["Base Color"]
    if color_strength < 1:
        # Mix with the baked parcel colours or the authored joint pattern.
        blend = nodes.new("ShaderNodeMixRGB")
        blend.inputs[0].default_value = color_strength
        if base.is_linked:
            links.new(base.links[0].from_socket, blend.inputs[1])
        else:
            blend.inputs[1].default_value = base.default_value
        links.new(textures["Color"], blend.inputs[2])
        links.new(blend.outputs["Color"], base)
    else:
        links.new(textures["Color"], base)
    links.new(textures["Roughness"], shader.inputs["Roughness"])

    normal = nodes.new("ShaderNodeNormalMap")
    normal.inputs["Strength"].default_value = normal_strength
    links.new(textures["NormalGL"], normal.inputs["Color"])
    links.new(normal.outputs["Normal"], shader.inputs["Normal"])


def apply_site_materials(pbr_root):
    site = next(
        obj for obj in bpy.context.scene.objects
        if obj.type == "EMPTY" and obj.name.split(".")[0] == "terrain"
        and any(child.name == "coastal slopes and ridges" for child in obj.children)
    )
    terrain_material = bpy.data.objects["coastal slopes and ridges"].data.materials[0]
    scans = {}
    counts = {"Ground110": 0, "Concrete034": 0, "Wood051": 0}
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        for slot in obj.material_slots:
            original = slot.material
            if original is None:
                continue
            name = original.name.split(".")[0]
            if obj.parent == site and original == terrain_material:
                settings = ("Ground110", 2.1, 0.24, 0.25)
            elif obj.parent == site and (obj.name.startswith("path:") or name == "pavers"):
                settings = ("Concrete034", 1.1, 0.43, 0.37)
            elif obj.name == "main/base:deck" and name == "deck":
                settings = ("Wood051", 0.8, 0.78, 0.44)
            else:
                continue
            asset = settings[0]
            key = (original, asset)
            if key not in scans:
                material = original.copy()
                material.name = f"Aspen {asset} - {original.name}"
                apply_scan(material, pbr_root, *settings)
                scans[key] = material
            slot.material = scans[key]
            counts[asset] += 1
    if not all(counts.values()):
        raise RuntimeError(f"Missing Aspen material assignments: {counts}")
    print("PBR assignments", counts)
