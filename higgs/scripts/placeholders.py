#!/usr/bin/env python3
"""Stand-in media so the static studio runs before any Higgsfield asset exists.
Writes higgs/assets/placeholders/<id>.webp for every image asset and, when the real hero frames are missing,
a schematic construction sequence in higgs/assets/frames/{desktop,mobile} + frames.json (placeholder:true).
  python3 higgs/scripts/placeholders.py
"""
import json, math, os, sys
from PIL import Image, ImageDraw, ImageFont

HIGGS = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
manifest = json.load(open(os.path.join(HIGGS, 'manifest.json')))
styles = json.load(open(os.path.join(HIGGS, 'styles.json')))
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
FONT_R = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
def font(sz, bold=True):
    try: return ImageFont.truetype(FONT if bold else FONT_R, sz)
    except Exception: return ImageFont.load_default()

STYLE_COL = {'mountain-modern': ((62, 48, 36), (140, 98, 58)), 'california-modern': ((120, 100, 78), (226, 196, 150)), 'modern-farmhouse': ((70, 84, 72), (200, 206, 190))}
def gradient(w, h, a, b):
    im = Image.new('RGB', (w, h)); px = im.load()
    for y in range(h):
        t = y / (h - 1)
        c = tuple(int(a[i] * (1 - t) + b[i] * t) for i in range(3))
        for x in range(w): px[x, y] = c
    return im

def label(im, big, small):
    d = ImageDraw.Draw(im); w, h = im.size
    d.text((w // 2, h // 2 - h // 14), big, font=font(h // 12), fill=(255, 255, 255), anchor='mm')
    d.text((w // 2, h // 2 + h // 14), small, font=font(h // 28, False), fill=(255, 235, 210), anchor='mm')
    d.text((w - 24, h - 20), 'PLACEHOLDER', font=font(h // 36), fill=(251, 118, 42), anchor='rm')

os.makedirs(os.path.join(HIGGS, 'assets/placeholders'), exist_ok=True)
for a in manifest['assets']:
    if a['kind'] != 'image': continue
    sty = a.get('style') or 'mountain-modern'
    top, bot = STYLE_COL.get(sty, ((50, 50, 60), (120, 120, 130)))
    if a['id'].startswith('ext-'): top, bot = (30, 40, 60), (110, 100, 90)
    if a['id'].startswith('fin-'):
        k = a['id'].split('-')[-1]
        top, bot = {'navy': ((18, 30, 70), (60, 80, 140)), 'ivory': ((200, 190, 170), (245, 238, 220)), 'oak': ((130, 96, 56), (214, 170, 110))}.get(k, (top, bot))
    im = gradient(1920, 1080, top, bot); label(im, a['title'], a['id'])
    im.save(os.path.join(HIGGS, 'assets/placeholders', a['id'] + '.webp'), quality=70)

# ---- demo overlays for layer assets (translucent colour bands so the compositing mechanic is visible before real media exists)
os.makedirs(os.path.join(HIGGS, 'assets/placeholders/layers'), exist_ok=True)
COLS = [(40, 70, 140), (120, 150, 110), (150, 120, 80), (60, 60, 60), (180, 160, 130)]
for k, a in enumerate([x for x in manifest['assets'] if x.get('layer_out')]):
    im = Image.new('RGBA', (1920, 1080), (0, 0, 0, 0)); d = ImageDraw.Draw(im); c = COLS[k % len(COLS)]
    y0 = 560 + (k % 3) * 60
    d.rounded_rectangle([260, y0, 1660, y0 + 150], 30, fill=c + (150,)); d.text((960, y0 + 75), a['label'], font=font(48), fill=(255, 255, 255, 255), anchor='mm')
    im.save(os.path.join(HIGGS, 'assets/placeholders/layers', a['id'] + '.webp'), quality=80)

# ---- hero placeholder sequence (schematic house that "builds") ----
frames_json = os.path.join(HIGGS, 'assets/frames.json')
if os.path.exists(frames_json) and not json.load(open(frames_json)).get('placeholder', True):
    print('real hero frames present; leaving them alone'); sys.exit(0)

def house(stage, w, h):
    sky = gradient(w, h, (24, 34, 56), (150, 128, 108) if stage >= 4 else (96, 98, 110))
    d = ImageDraw.Draw(sky)
    gy = int(h * 0.80); d.rectangle([0, gy, w, h], fill=(70, 56, 44) if stage < 4 else (62, 84, 52))
    x0, x1, y0, y1 = int(w * .22), int(w * .78), int(h * .38), gy
    mid = (x0 + x1) // 2
    body = [(x0, y1), (x0, y0 + 40), (mid - 60, y0 + 40), (mid - 60, y0), (x1, y0), (x1, y1)]
    if stage == 0:
        for i in range(12): d.line([(x0 + i * (x1 - x0) // 11, y1 + 6), (x0 + i * (x1 - x0) // 11, y1 + 22)], fill=(251, 118, 42), width=4)
        d.line(body + [body[0]], fill=(120, 230, 255), width=3)
        for k in range(1, 6): d.line([(x0, y0 + k * 50), (x1, y0 + k * 50)], fill=(80, 180, 210), width=1)
    elif stage == 1:
        d.line(body + [body[0]], fill=(200, 205, 210), width=4)
        for x in range(x0, x1, 28): d.line([(x, y0 + 40), (x, y1)], fill=(170, 176, 184), width=3)
        for y in range(y0 + 60, y1, 70): d.line([(x0, y), (x1, y)], fill=(150, 156, 164), width=3)
    elif stage == 2:
        d.polygon(body, fill=(236, 238, 240)); d.line(body + [body[0]], fill=(180, 184, 190), width=3)
        for wx in range(x0 + 40, x1 - 40, 120): d.rectangle([wx, y0 + 90, wx + 60, y0 + 190], fill=(40, 46, 56))
    else:
        d.polygon(body, fill=(52, 50, 52)); d.line(body + [body[0]], fill=(30, 28, 30), width=3)
        for wx in range(x0 + 40, x1 - 40, 120): d.rectangle([wx, y0 + 90, wx + 60, y0 + 190], fill=(255, 214, 140) if stage == 4 else (70, 90, 110))
        d.rectangle([x0, y0 - 14, x1, y0 + 2], fill=(34, 34, 36))
    if stage == 4:
        for tx in (int(w * .08), int(w * .90), int(w * .12)): d.polygon([(tx, gy), (tx - 50, gy), (tx - 25, gy - 160)], fill=(30, 66, 40))
        d.arc([int(w * .3), gy - 30, int(w * .9), gy + 90], 190, 330, fill=(190, 180, 160), width=8)
    d.text((24, h - 20), 'PLACEHOLDER SEQUENCE', font=font(max(12, h // 40)), fill=(251, 118, 42), anchor='lm')
    return sky

def blend(a, b, t): return Image.blend(a, b, t)
stages = styles['exteriorStages']
profiles = {'desktop': (1280, 720, 160), 'mobile': (720, 405, 96)}
info = {}
for name, (w, h, total) in profiles.items():
    d = os.path.join(HIGGS, 'assets/frames', name); os.makedirs(d, exist_ok=True)
    for f in os.listdir(d): os.remove(os.path.join(d, f))
    imgs = [house(i, w, h) for i in range(5)]
    per = total // 4; n = 0; beats = []
    for i in range(4):
        for k in range(per):
            t = k / (per - 1); t = t * t * (3 - 2 * t)
            n += 1; blend(imgs[i], imgs[i + 1], t).save(os.path.join(d, f'{n:04d}.webp'), quality=60)
        beats.append({'start': n - per, 'end': n - 1, 'clip': f'vid-ext-{i + 1}', 'title': stages[i + 1]['title'], 'body': stages[i + 1]['body']})
    info[name] = {'dir': f'frames/{name}', 'count': n, 'ext': 'webp', 'pad': 4, 'beats': beats}
json.dump({'placeholder': True, 'stages': [{'id': s['id'], 'title': s['title'], 'body': s['body']} for s in stages], **info}, open(frames_json, 'w'), indent=2)
print('placeholders:', len([a for a in manifest['assets'] if a['kind'] == 'image']), 'stills +', info['desktop']['count'], 'desktop frames')
