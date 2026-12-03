# Render one still of the Aspen export in Blender Cycles, using the same camera pose as cam_path.json.
# Run: blender -b --factory-startup --python tools/aspen-master/blender/still.py -- --glb <file> --cam <file> --frame N --out <png> [--res 1280 720] [--samples 64]
# glTF is Y-up metres; Blender imports it Z-up (x, -z, y). Camera poses from cam_path.json are app coordinates (x, y, z).
import argparse
import json
import math
import os
from pathlib import Path
import sys
import time

import bpy
from mathutils import Vector

# Blender executes a script passed to --python without adding its directory to sys.path.
sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from site_detail import add_ocean, apply_site_materials
from foliage import replace_scrub_cards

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
p.add_argument("--foliage", action="store_true", help="Replace the export's hillside scrub cards")
p.add_argument("--pbr", type=Path, help="Folder containing the ambientCG site materials")
a = p.parse_args(argv)

started = time.perf_counter()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(a.glb))

def to_blender(x, y, z):
    return Vector((x, -z, y))

with open(a.cam, encoding="utf-8") as camera_file:
    cam_data = json.load(camera_file)
pose = cam_data["frames"][a.frame]
cam = bpy.data.cameras.new("Cam")
cam.lens_unit = "FOV"
cam.angle_y = math.radians(pose["fov"])
cam.sensor_fit = "VERTICAL"
cam.clip_start = 0.15
cam.clip_end = 42000 if a.ocean else 3000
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

# Use the supplied HDRI or the existing flat world.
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
    add_ocean(to_blender, pose["t"])
if a.foliage:
    replace_scrub_cards()
if a.pbr:
    apply_site_materials(a.pbr)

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
render_started = time.perf_counter()
bpy.ops.render.render(write_still=True)
print("RENDER_SECONDS", round(time.perf_counter() - render_started, 2), "device", scene.cycles.device, "samples", a.samples)
print("TOTAL_SECONDS", round(time.perf_counter() - started, 2))
print("WROTE", a.out)
