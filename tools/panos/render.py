"""Render settled Cuby scene exports as budgeted 4K equirectangular WebPs."""
import argparse
from base64 import b64encode
from hashlib import file_digest, sha256
from io import BytesIO
import json
import os
import math
from mmap import mmap, ACCESS_READ
from pathlib import Path
import sys
from struct import unpack_from
from time import monotonic

import bpy
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image, ImageFilter, __version__ as pillow_version

TOOLS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOLS / 'stills'))
sys.path.insert(0, str(TOOLS))
from look import apply_materials, lighting, xyz, ASSETS
from importlib import import_module
load_cycles = import_module('render-panoramas').load_cycles

SIZE = (4096, 2048)
SAMPLES = 24
MAX_BYTES = 540_000  # 33 stations x 540 KB = 17.82 MB
MAX_FILES = 33
PRIVATE_HOME = 'la-rebuild'


def digest(path):
    with path.open('rb') as handle:
        return file_digest(handle, 'sha256').hexdigest()


def scene_digest(path):
    # GLTFExporter writes image chunks in asynchronous encode order and adds
    # random material UUIDs under extras. Hash the content each accessor and
    # image refers to, along with the renderable scene graph.
    with path.open('rb') as handle, mmap(handle.fileno(), 0, access=ACCESS_READ) as data:
        magic, version, total, json_size, json_type = unpack_from('<4sIII4s', data)
        if (magic, version, total, json_type) != (b'glTF', 2, len(data), b'JSON'):
            raise ValueError(f'Invalid GLB export {path}')
        document = json.loads(data[20:20 + json_size])
        bin_header = 20 + json_size
        bin_size, bin_type = unpack_from('<I4s', data, bin_header)
        start = bin_header + 8
        if bin_type != b'BIN\x00' or start + bin_size != len(data) or len(document.pop('buffers')) != 1:
            raise ValueError(f'Expected one embedded GLB buffer in {path}')
        views = []
        for view in document.pop('bufferViews'):
            offset = start + view.pop('byteOffset', 0)
            views.append({**view, 'content': sha256(data[offset:offset + view['byteLength']]).hexdigest()})

    def normalize(value):
        if isinstance(value, list):
            return [normalize(item) for item in value]
        if isinstance(value, dict):
            return {key: views[item] if key == 'bufferView' else normalize(item)
                    for key, item in value.items() if key != 'extras'}
        return value

    return sha256(json.dumps(normalize(document), sort_keys=True).encode()).hexdigest()


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix('.tmp')
    temp.write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n')
    temp.replace(path)


def station_hash(scene_hash, pose, seconds):
    fields = [scene_hash, pose, SIZE, SAMPLES, seconds]
    return sha256(json.dumps(fields, sort_keys=True).encode()).hexdigest()


def setup(model, meta, threads, seconds):
    scene = load_cycles(model, SAMPLES, threads, seconds)
    cycles = scene.cycles
    cycles.use_adaptive_sampling = True
    cycles.use_light_tree = True
    cycles.adaptive_threshold = 0.095
    cycles.max_bounces = 7
    cycles.diffuse_bounces = 4
    cycles.glossy_bounces = 3
    cycles.transparent_max_bounces = 12
    cycles.sample_clamp_indirect = 5
    cycles.sample_clamp_direct = 16
    apply_materials(scene, meta.get('ground') in ('desert', 'gravel'), 'day')

    lens = bpy.data.cameras.new('Panorama')
    lens.type = 'PANO'
    lens.panorama_type = 'EQUIRECTANGULAR'
    lens.clip_start = 0.03
    lens.clip_end = 10000
    camera = bpy.data.objects.new('Panorama', lens)
    scene.collection.objects.link(camera)
    scene.camera = camera
    # The sphere shader reads Three.js +X at u=0.5 and +Z at u=0.75.
    forward = xyz((1, 0, 0))
    up = Vector((0, 0, 1))
    camera.rotation_mode = 'QUATERNION'
    camera.rotation_quaternion = Matrix((forward.cross(up), up, -forward)).transposed().to_quaternion()

    scene.render.resolution_x, scene.render.resolution_y = SIZE
    scene.render.use_file_extension = False
    scene.view_settings.look = 'AgX - Medium Low Contrast'
    scene.view_settings.use_white_balance = True
    scene.view_settings.white_balance_temperature = 6550
    return scene


def set_lighting(scene, meta, exterior):
    # Remove the previous station's rig when moving from rooms to the deck.
    for obj in tuple(scene.objects):
        if obj.type == 'LIGHT' or obj.name.startswith('Window exposure filter'):
            bpy.data.objects.remove(obj, do_unlink=True)
    # Keep interior daylight through portals even when the camera is out on the deck.
    lighting(scene, meta, {'kind': 'interior', 'light': 'day',
                           'skyTuning': {'cloudSheets': True, 'exposureScale': 1.5 if exterior else 1.0}})
    for obj in scene.objects:
        if obj.type == 'LIGHT' and obj.name.startswith('Daylight through glazing'):
            obj.visible_camera = obj.visible_glossy = obj.visible_transmission = False
    scene.view_settings.exposure = 0.45 if exterior else 1.85


def check_camera(scene, pose):
    view = pose['view']
    eye = xyz(view['pos'])
    aim = (xyz(view['target']) - eye).normalized()
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    bearings = [i * math.tau / 8 for i in range(8)]
    for direction, clearance in [(aim, 0.32), (Vector((0, 0, 1)), 0.18), (Vector((0, 0, -1)), 0.24),
                                 *((Vector((math.cos(i), math.sin(i), 0)), 0.12) for i in bearings)]:
        if scene.ray_cast(graph, eye, direction, distance=clearance)[0]:
            raise RuntimeError(f"Obstructed camera at {view['pos']} ({view['name']})")


def finish(image):
    # Bloom wraps in longitude; the sphere has no corners for a vignette.
    quarter = image.resize((1024, 512), Image.Resampling.BOX)
    pixels = np.asarray(quarter, dtype=np.float32)
    highlights = np.clip((pixels.max(axis=2, keepdims=True) - 223) / 32, 0, 1)
    wrapped = np.pad((pixels * highlights).astype(np.uint8), ((0, 0), (16, 16), (0, 0)), mode='wrap')
    bloom = Image.fromarray(wrapped).filter(ImageFilter.GaussianBlur(2.4))
    bloom = bloom.resize((4224, 2048), Image.Resampling.BILINEAR).crop((64, 0, 4160, 2048))
    return Image.blend(image, Image.fromarray(np.minimum(np.asarray(image, dtype=np.int16) +
                       np.asarray(bloom, dtype=np.int16), 255).astype(np.uint8)), 0.055)


def audit(image):
    pixels = np.asarray(image, dtype=np.int16)
    seam = float(np.abs(pixels[:, -1] - pixels[:, 0]).mean())
    adjacent = float(np.abs(np.diff(pixels[:, list(range(-16, 0)) + list(range(16))], axis=1)).mean())
    poles = [float(pixels[i].std(axis=0).mean()) for i in (0, -1)]
    if seam > max(12, adjacent * 4) or max(poles) > 24:
        raise RuntimeError(f'Malformed sphere: seam={seam:.1f}, adjacent={adjacent:.1f}, polar variation={poles}')
    return {'seam_delta': round(seam, 2), 'nearby_delta': round(adjacent, 2),
            'polar_stddev': [round(x, 2) for x in poles]}


def encode(image, path):
    temp = path.with_suffix('.tmp')
    for quality in (82, 80, 78, 75, 72, 68, 64, 58, 50, 40, 30):
        image.save(temp, 'WEBP', quality=quality, method=5)
        if temp.stat().st_size <= MAX_BYTES:
            with Image.open(temp) as check:
                check.load()
                if check.size != SIZE:
                    raise RuntimeError('Incorrect WebP dimensions')
                metrics = audit(check)
            temp.replace(path)
            return quality, metrics
    temp.unlink(missing_ok=True)
    raise RuntimeError(f'Could not fit {path.name} in {MAX_BYTES} bytes')


def preview(image):
    tiny = BytesIO()
    image.resize((64, 32), Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(0.7)).save(tiny, 'WEBP', quality=62)
    return b64encode(tiny.getvalue()).decode('ascii')


def proof_crops(image, path, view):
    x, y, z = (b - a for a, b in zip(view['pos'], view['target'], strict=True))
    u = round((0.5 + math.atan2(z, x) / math.tau) * SIZE[0])
    v = round((0.5 - math.atan2(y, math.hypot(x, z)) / math.pi) * SIZE[1])
    # Roll around the seam for a pixel-for-pixel crop of the opening view.
    facing = np.roll(np.asarray(image), SIZE[0] // 2 - u, axis=1)
    v = max(260, min(SIZE[1] - 260, v))
    Image.fromarray(facing[v - 260:v + 260, 1448:2648]).save(path.with_name('view-100.png'))
    seam = Image.new('RGB', (512, 768))
    mid = SIZE[1] // 2
    seam.paste(image.crop((3840, mid - 384, 4096, mid + 384)), (0, 0))
    seam.paste(image.crop((0, mid - 384, 256, mid + 384)), (256, 0))
    seam.save(path.with_name('seam-100.png'))
    poles = Image.new('RGB', (1024, 512))
    poles.paste(image.crop((1536, 0, 2560, 256)), (0, 0))
    poles.paste(image.crop((1536, 1792, 2560, 2048)), (0, 256))
    poles.save(path.with_name('poles-100.png'))


def finished(file, receipt, fingerprint=None):
    return (receipt and (fingerprint is None or receipt['input'] == fingerprint)
            and file.is_file() and file.stat().st_size <= MAX_BYTES and digest(file) == receipt['sha256'])


def publish(catalog, output, state, dest):
    manifests = {}
    for home, stations in catalog.items():
        entries = []
        for station in stations:
            key = f"{home}/{station['id']}"
            receipt = state.get(key)
            file = output / f'{key}.webp'
            if not finished(file, receipt):
                continue
            target = dest / f'{key}.webp'
            if not finished(target, receipt):
                target.parent.mkdir(parents=True, exist_ok=True)
                temp = target.with_suffix('.tmp')
                temp.write_bytes(file.read_bytes())
                temp.replace(target)
            entries.append({k: receipt[k] for k in ('id', 'view', 'blur')})
        if entries:
            manifests[home] = {'complete': len(entries) == len(stations), 'stations': entries}
    private = manifests.pop(PRIVATE_HOME, None)
    write_json(dest / 'manifest.json', manifests)
    private_manifest = dest / PRIVATE_HOME / 'manifest.json'
    if private or private_manifest.exists():
        write_json(private_manifest, {PRIVATE_HOME: private} if private else {})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('home')
    parser.add_argument('exports', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--publish', type=Path)
    parser.add_argument('--proof', action='store_true')
    parser.add_argument('--threads', type=int, choices=(1, 2, 3), default=3)
    parser.add_argument('--seconds', type=int, choices=range(1, 421), default=420, metavar='1..420')
    args = parser.parse_args()
    catalog = json.loads(Path(__file__).with_name('stations.json').read_text())
    if sum(map(len, catalog.values())) > MAX_FILES:
        parser.error(f'At most {MAX_FILES} stations')
    home = args.home
    model = args.exports / f'{home}.glb'
    meta = json.loads(model.with_suffix('.json').read_text())
    poses = meta.pop('poses')
    receipt_path = args.output / 'run.json'
    state = json.loads(receipt_path.read_text()) if receipt_path.exists() else {}
    components = (Path(__file__), TOOLS / 'render-panoramas.py', TOOLS / 'stills/look.py',
                  TOOLS / 'stills/atmosphere.py')
    material_assets = [ASSETS / 'tex' / f'{name}.bin' for name in
                       ('desert_ground', 'sandy_gravel', 'coastal_dry', 'coastal_turf', 'forest_ground', 'coastal_rock')]
    hashes = [digest(p) for p in (*components, *material_assets) if p.is_file()]
    scene_hash = sha256(json.dumps([hashes, scene_digest(model), meta, bpy.app.build_hash.decode(), pillow_version],
                                   sort_keys=True).encode()).hexdigest()
    jobs = {f'{home}/{station}': pose for station, pose in poses.items()}
    fingerprints = {key: station_hash(scene_hash, pose, args.seconds) for key, pose in jobs.items()}
    if args.publish:
        state = {key: receipt for key, receipt in state.items() if not key.startswith(f'{home}/')
                 or receipt['input'] == fingerprints.get(key)}
        write_json(receipt_path, state)
    scene = None
    exterior = None
    failures = 0
    only = {x for x in os.environ.get('CUBY_PANOS_ONLY', '').split(',') if x}
    for station in catalog[home][:1] if args.proof else [x for x in catalog[home] if not only or x['id'] in only]:
        key = f"{home}/{station['id']}"
        pose = jobs[key]
        fingerprint = fingerprints[key]
        file = args.output / f'{key}.webp'
        if finished(file, state.get(key), fingerprint):
            if args.proof:
                with Image.open(file) as image:
                    proof_crops(image, file, pose['view'])
            print(f'{key}: verified cache hit', flush=True)
            continue
        started = monotonic()
        file.parent.mkdir(parents=True, exist_ok=True)
        try:
            if scene is None:
                scene = setup(model, meta, args.threads, args.seconds)
            check_camera(scene, pose)
            if exterior != pose['exterior']:
                exterior = pose['exterior']
                set_lighting(scene, meta, exterior)
            scene.camera.location = xyz(pose['view']['pos'])
            raw = file.with_suffix('.render.png')
            scene.render.filepath = str(raw)
            print(f'{key}: Cycles {SIZE[0]}×{SIZE[1]}, {SAMPLES} spp, {args.threads} threads', flush=True)
            try:
                bpy.ops.render.render(write_still=True)
                with Image.open(raw) as image:
                    frame = finish(image.convert('RGB'))
                quality, metrics = encode(frame, file)
            finally:
                raw.unlink(missing_ok=True)
            with Image.open(file) as image:
                blur = preview(image)
                if args.proof:
                    proof_crops(image, file, pose['view'])
            state[key] = {'id': station['id'], 'view': pose['view'], 'blur': blur, 'input': fingerprint,
                          'sha256': digest(file), 'seconds': round(monotonic() - started, 1),
                          'bytes': file.stat().st_size, 'quality': quality, **metrics}
            write_json(receipt_path, state)
            if args.publish:
                publish(catalog, args.output, state, args.publish)
            print(f'{key}: {state[key]["seconds"]}s, {file.stat().st_size} B, q{quality}, {metrics}', flush=True)
        except (OSError, RuntimeError) as error:
            print(f'{key}: {error}', file=sys.stderr, flush=True)
            failures += 1
    if args.publish:
        publish(catalog, args.output, state, args.publish)
    return bool(failures)


if __name__ == '__main__':
    sys.exit(main())
