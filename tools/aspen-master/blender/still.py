# Render one still of the Aspen export in Blender Cycles, using the same camera pose as cam_path.json.
# Run: blender -b --factory-startup --python tools/aspen-master/blender/still.py -- --glb <file> --frame N --out <png> [--res 1280 720] [--samples 64]
# glTF is Y-up metres; Blender imports it Z-up (x, -z, y). Camera poses from cam_path.json are app coordinates (x, y, z).
import bpy, json, math, sys, argparse, os
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
p = argparse.ArgumentParser()
p.add_argument("--glb", required=True)
p.add_argument("--cam", required=True, help="cam_path.json")
p.add_argument("--frame", type=int, default=0)
p.add_argument("--out", required=True)
p.add_argument("--res", type=int, nargs=2, default=[1280, 720])
p.add_argument("--samples", type=int, default=64)
p.add_argument("--device", default="CPU")
p.add_argument("--hdr", default="")
p.add_argument("--gpu", action="store_true", help="Intel Arc via oneAPI")
p.add_argument("--ocean", action="store_true")
a = p.parse_args(argv)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(a.glb))

def to_blender(x, y, z):
    return Vector((x, -z, y))

cam_data = json.load(open(a.cam))
pose = cam_data["frames"][a.frame]
cam = bpy.data.cameras.new("Cam")
cam.lens_unit = "FOV"
cam.angle_y = math.radians(pose["fov"])
cam.sensor_fit = "VERTICAL"
cam.clip_start = 0.15
cam.clip_end = 3000
cam_obj = bpy.data.objects.new("Cam", cam)
bpy.context.scene.collection.objects.link(cam_obj)
bpy.context.scene.camera = cam_obj
cam_obj.location = to_blender(*pose["position"])
direction = to_blender(*pose["target"]) - cam_obj.location
cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

# Sun matched to the app: azimuth -36 deg, elevation 10 deg, colour #ffd4a3.
sun_data = bpy.data.lights.new("Sun", type="SUN")
sun_data.energy = 5.0
sun_data.color = (1.0, 0.83, 0.64)
sun_data.angle = math.radians(0.6)
sun = bpy.data.objects.new("Sun", sun_data)
bpy.context.scene.collection.objects.link(sun)
az, el = math.radians(-36), math.radians(10)
d = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)))
sun.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()

# Sky: flat warm-blue world as a placeholder until the CC0 HDRI is added (P2).
world = bpy.data.worlds.new("World")
bpy.context.scene.world = world
world.use_nodes = True
nt = world.node_tree
bg = nt.nodes["Background"]
if a.hdr:
    env = nt.nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(os.path.abspath(a.hdr))
    nt.links.new(env.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 1.0
else:
    bg.inputs[0].default_value = (0.45, 0.6, 0.8, 1)
    bg.inputs[1].default_value = 1.0

if a.ocean:
    # Sea on the +Z side of the app (= -Y in Blender). Single plane at the app's sea level.
    bpy.ops.mesh.primitive_plane_add(size=6000, location=(0, -(120.0), -2.6))
    sea = bpy.context.active_object
    sea.name = "Ocean"
    m = bpy.data.materials.new("Sea")
    m.use_nodes = True
    pb = m.node_tree.nodes["Principled BSDF"]
    pb.inputs["Base Color"].default_value = (0.02, 0.09, 0.16, 1)
    pb.inputs["Roughness"].default_value = 0.04
    pb.inputs["Coat Weight"].default_value = 0.0
    pb.inputs["Specular IOR Level"].default_value = 0.6
    sea.data.materials.append(m)

scene = bpy.context.scene
scene.render.engine = "CYCLES"
if a.gpu:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "ONEAPI"
    for d in prefs.get_devices_for_type("ONEAPI"):
        d.use = d.type == "ONEAPI"
    scene.cycles.device = "GPU"
else:
    scene.cycles.device = a.device
scene.cycles.samples = a.samples
scene.cycles.use_denoising = True
scene.cycles.denoiser = "OPENIMAGEDENOISE"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "None"
scene.render.resolution_x, scene.render.resolution_y = a.res
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = os.path.abspath(a.out)
import time as _t
_t0 = _t.time()
bpy.ops.render.render(write_still=True)
print("RENDER_SECONDS", round(_t.time() - _t0, 2), "device", scene.cycles.device, "samples", a.samples)
print("WROTE", a.out)
