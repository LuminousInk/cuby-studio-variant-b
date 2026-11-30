#!/usr/bin/env python3
"""Blind A/B pair images for comparing two capture sets of the same views.

  python3 tools/qa/make-ab-pairs.py --before <dir with high|medium|low/*.png> --after <dir> --out <dir> [--salt s]

Writes <out>/<tier>/<lens>/<id>.jpg (A left, B right; which side is "after" is a deterministic
hash of tier/lens/style/view/salt) and <out>/key.json mapping id -> {tier, lens, style, view, after}.
Never show key.json to a judge. Unblind afterwards and count wins per tier/view/style.
"""
import argparse, hashlib, json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ap = argparse.ArgumentParser()
ap.add_argument('--before', required=True); ap.add_argument('--after', required=True); ap.add_argument('--out', required=True)
ap.add_argument('--salt', default='cuby'); ap.add_argument('--lenses', default='photo,render,listing')
ap.add_argument('--tiers', default='high,medium,low')
a = ap.parse_args()
BEFORE, AFTER, OUT = Path(a.before), Path(a.after), Path(a.out)
styles = ['california-modern', 'japandi', 'mid-century-modern', 'coastal', 'warm-minimal-organic']
views = ['great', 'kitchen', 'dining', 'master', 'bedroom', 'bath', 'great-golden', 'master-golden', 'great-night', 'master-night']
try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 30)
except OSError:
    font = ImageFont.load_default()
key = {}
for tier in a.tiers.split(','):
    for lens in a.lenses.split(','):
        d = OUT / tier / lens; d.mkdir(parents=True, exist_ok=True)
        n = 0
        for s in styles:
            for v in views:
                b, f = BEFORE / tier / f'{s}-{v}.png', AFTER / tier / f'{s}-{v}.png'
                if not (b.exists() and f.exists()):
                    print('missing', tier, s, v); continue
                n += 1
                pid = f'{tier[0]}{lens[0]}{n:02d}'
                after_left = int(hashlib.sha256(f'{tier}{lens}{s}{v}{a.salt}'.encode()).hexdigest(), 16) % 2 == 0
                L, R = (f, b) if after_left else (b, f)
                il, ir = Image.open(L).convert('RGB'), Image.open(R).convert('RGB')
                if il.width > 1000:
                    il, ir = il.resize((960, 600), Image.LANCZOS), ir.resize((960, 600), Image.LANCZOS)
                w, h = il.size; gap, top = 16, 44
                c = Image.new('RGB', (2 * w + gap, h + top), (24, 24, 24))
                c.paste(il, (0, top)); c.paste(ir, (w + gap, top))
                dr = ImageDraw.Draw(c)
                dr.text((10, 6), f'{pid}  A', fill=(255, 255, 255), font=font)
                dr.text((w + gap + 10, 6), 'B', fill=(255, 255, 255), font=font)
                c.save(d / f'{pid}.jpg', quality=92)
                key[pid] = {'tier': tier, 'lens': lens, 'style': s, 'view': v, 'after': 'A' if after_left else 'B'}
json.dump(key, open(OUT / 'key.json', 'w'), indent=1)
print(len(key), 'pairs ->', OUT)
