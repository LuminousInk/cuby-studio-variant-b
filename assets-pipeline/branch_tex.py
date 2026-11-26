# Composite photoscanned fir twig sprays (Poly Haven fir_tree_01 atlas, CC0) into a dense branch-spray card texture.
#   python3 branch_tex.py <twig_atlas_rgba.webp> <out.webp> [seed] [variant: fir|spruce]
import sys, random, math
import numpy as np
from PIL import Image, ImageEnhance
from scipy import ndimage

src, out = sys.argv[1], sys.argv[2]
seed = int(sys.argv[3]) if len(sys.argv) > 3 else 1
variant = sys.argv[4] if len(sys.argv) > 4 else 'fir'
random.seed(seed)
atlas = Image.open(src).convert('RGBA')
A = np.asarray(atlas)[:, :, 3]
lab, n = ndimage.label(A > 60)
sprays = []
for i, sl in enumerate(ndimage.find_objects(lab)):
    ys, xs = sl
    h, w = ys.stop - ys.start, xs.stop - xs.start
    area = (lab[sl] == i + 1).sum()
    if xs.start < 170: continue                 # bark strip on the left
    if area < 2500 or h < 80: continue          # crumbs, sticks, grass blades
    crop = atlas.crop((xs.start, ys.start, xs.stop, ys.stop))
    m = (lab[sl] == i + 1)
    rgb = np.asarray(crop)[:, :, :3][m].astype(np.float32)
    density = area / float(h * w)
    if rgb[:, 1].mean() < rgb[:, 0].mean() * 1.12 or density < 0.12 or w > 600:
        continue  # bare sticks / bark / grass blades
    mask = Image.fromarray((m * 255).astype(np.uint8))
    a = Image.fromarray(np.minimum(np.asarray(crop)[:, :, 3], np.asarray(mask)))
    crop.putalpha(a)
    sprays.append(crop)
print('sprays', len(sprays), [s.size for s in sprays])

W, H = 1024, 512
canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
def stamp(img, cx, cy, angle_deg, scale, tint=1.0):
    s = img.resize((max(1, int(img.width * scale)), max(1, int(img.height * scale))), Image.LANCZOS)
    if tint != 1.0: s = Image.merge('RGBA', (*ImageEnhance.Brightness(s.convert('RGB')).enhance(tint).split(), s.getchannel('A')))
    s = s.rotate(angle_deg, resample=Image.BICUBIC, expand=True)
    canvas.alpha_composite(s, (int(cx - s.width / 2), int(cy - s.height / 2)))

# branch spine from the trunk (u=0, left) to the tip (u=1, right), slightly arched; sprays point outward (to the right)
spine = lambda t: (30 + t * (W - 90), H / 2 + math.sin(t * math.pi) * -18)
# far/back layer darker, front layer brighter -> some depth inside the card
for layer, (count, tint, sc) in enumerate([(22, 0.6, 0.66), (26, 0.8, 0.6), (20, 1.0, 0.54)]):
    for k in range(count):
        t = 0.05 + 0.88 * (k + random.random() * 0.5) / count
        x, y = spine(t)
        side = -1 if k % 2 else 1
        spread = (1 - t) * 0.8 + 0.3             # wider near the trunk, narrow at the tip
        y += side * random.uniform(5, 85) * spread
        # sprays in the atlas point UP (base at the bottom): turn them to point along +x (outward), fanned fishbone-style
        ang = -90 + side * random.uniform(25, 50)
        stamp(random.choice(sprays), x, y, ang, sc * (0.8 + random.random() * 0.4) * (1.0 - t * 0.3), tint)
# a few sprays at the tip pointing straight out
for k in range(4):
    x, y = spine(0.97)
    stamp(random.choice(sprays), x - 30, y + random.uniform(-20, 20), -90 + random.uniform(-12, 12), 0.5, 1.0)

arr = np.asarray(canvas).astype(np.float32)
if variant == 'spruce':
    arr[:, :, 0] *= 0.82; arr[:, :, 1] *= 0.95; arr[:, :, 2] *= 1.05
img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
# dilate colour into transparent pixels so mip-mapping does not pull in black fringes
rgb = np.asarray(img)[:, :, :3].astype(np.float32); a = np.asarray(img)[:, :, 3]
filled = rgb.copy(); known = a > 20
for _ in range(6):
    blur = ndimage.uniform_filter(filled * known[..., None], size=(5, 5, 1)); cnt = ndimage.uniform_filter(known.astype(np.float32), size=5)
    grow = (~known) & (cnt > 0.01)
    filled[grow] = (blur[grow] / cnt[grow][:, None])
    known = known | grow
out_img = Image.fromarray(np.concatenate([np.clip(filled, 0, 255).astype(np.uint8), a[..., None]], axis=2))
out_img.save(out, 'WEBP', quality=90, alpha_quality=100, method=6)
prev = Image.new('RGBA', out_img.size, (60, 80, 110, 255)); prev.alpha_composite(out_img); prev.convert('RGB').save(out.replace('.webp', '_preview.png'))
print('wrote', out)
