# Procedural leafy-twig cards (RGBA, own work, CC0) used as the canopy cards of the coastal trees.
#   python3 gen_leaf.py <kind: olive|oak|jacaranda> <out.png>
import sys, math, random
from PIL import Image, ImageDraw, ImageFilter
kind, out = sys.argv[1:3]
S = 1024
random.seed({'olive': 3, 'oak': 5, 'jacaranda': 7}[kind])
im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(im)
P = {
  # leaf len, wid (px at 1024), pairs, base colour, tip colour, stem colour
  'olive': dict(L=190, W=34, pairs=9, c0=(86, 108, 78), c1=(150, 170, 140), stem=(96, 84, 64), branches=3),
  'oak': dict(L=120, W=62, pairs=8, c0=(40, 70, 36), c1=(86, 120, 56), stem=(70, 58, 40), branches=3),
  'jacaranda': dict(L=70, W=22, pairs=0, c0=(66, 120, 52), c1=(130, 175, 84), stem=(90, 80, 50), branches=7),
}[kind]
def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
def leaf(cx, cy, ang, L, W, t):
    # lanceolate/ovate leaf polygon along direction ang, with a pale midrib
    pts = []
    n = 14
    for i in range(n + 1):
        u = i / n
        w = math.sin(math.pi * u ** (0.8 if kind != 'oak' else 0.9)) * W / 2
        pts.append((u * L, -w))
    for i in range(n, -1, -1):
        u = i / n
        w = math.sin(math.pi * u ** (0.8 if kind != 'oak' else 0.9)) * W / 2
        pts.append((u * L, w))
    ca, sa = math.cos(ang), math.sin(ang)
    poly = [(cx + x * ca - y * sa, cy + x * sa + y * ca) for x, y in pts]
    col = lerp(P['c0'], P['c1'], t)
    d.polygon(poly, fill=col + (255,))
    d.line([(cx, cy), (cx + L * 0.92 * ca, cy + L * 0.92 * sa)], fill=lerp(col, (200, 210, 180), 0.35) + (255,), width=2)
def twig(x0, y0, ang, length, depth):
    # stem along ang with alternate leaf pairs, tip leaf
    steps = P['pairs'] if P['pairs'] else 8
    x, y = x0, y0
    for i in range(steps):
        t = i / steps
        seg = length / steps
        a = ang + math.sin(i * 0.7) * 0.05
        x2, y2 = x + seg * math.cos(a), y + seg * math.sin(a)
        d.line([(x, y), (x2, y2)], fill=P['stem'] + (255,), width=max(3, int(9 * (1 - t))))
        scale = 0.55 + 0.45 * math.sin(math.pi * min(1, t * 1.1 + 0.15))
        if P['pairs']:
            for sgn in (-1, 1):
                leaf(x2, y2, a + sgn * (0.75 + random.random() * 0.2), P['L'] * scale * (0.85 + random.random() * 0.3), P['W'] * scale, random.random())
        else:
            # bipinnate: pinna with many small leaflets
            for sgn in (-1, 1):
                pa = a + sgn * 1.0
                px, py = x2, y2
                for k in range(6):
                    qx, qy = px + 14 * math.cos(pa), py + 14 * math.sin(pa)
                    d.line([(px, py), (qx, qy)], fill=P['stem'] + (255,), width=2)
                    for s2 in (-1, 1):
                        leaf(qx, qy, pa + s2 * 1.1, P['L'] * (0.5 + 0.5 * math.sin(math.pi * (k + 1) / 7)) * 0.9, P['W'], random.random())
                    px, py = qx, qy
        x, y = x2, y2
    leaf(x, y, ang, P['L'] * 0.9, P['W'] * 1.0, 0.8)
    return x, y
# main axis plus side twigs
TL = 0.7 if kind == 'jacaranda' else 0.82
twig(S / 2, S - 30, -math.pi / 2, S * TL, 0)
for b in range(P['branches']):
    for sgn in (-1, 1):
        y0 = S - 30 - (0.25 + 0.2 * b) * S * 0.8
        twig(S / 2, y0, -math.pi / 2 + sgn * (0.7 + random.random() * 0.25), S * (0.36 - 0.05 * b) * (0.8 if kind == 'jacaranda' else 1), 1)
im = im.filter(ImageFilter.GaussianBlur(0.6))
im = im.resize((512, 512), Image.LANCZOS)
import numpy as np
a = np.array(im); m = a[..., 3] > 0
a[~m, :3] = a[m, :3].mean(axis=0).astype(np.uint8)  # no dark fringe when mip-mapped
Image.fromarray(a).save(out)
