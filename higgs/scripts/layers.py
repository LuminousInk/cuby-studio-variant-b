#!/usr/bin/env python3
"""Turn a restyled still into a transparent overlay: python3 layers.py <base.webp> <variant.webp> <out.webp> [mask.png]
Overlay = variant pixels where it differs from the base (blurred, thresholded, cleaned, feathered), limited to a dilated object mask when given
(guide renders of our model can supply masks/<room>-<axis>.png, white = the object)."""
import sys
from PIL import Image, ImageChops, ImageFilter
base, var, out = sys.argv[1:4]; mask_p = sys.argv[4] if len(sys.argv) > 4 else None
a = Image.open(base).convert('RGB'); b = Image.open(var).convert('RGB').resize(a.size)
d = ImageChops.difference(a, b).convert('L').filter(ImageFilter.GaussianBlur(3))
m = d.point(lambda v: 255 if v > 18 else 0).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9))   # close small holes
if mask_p:
    obj = Image.open(mask_p).convert('L').resize(a.size).filter(ImageFilter.MaxFilter(31))                       # allow for drift around the object
    m = ImageChops.multiply(m, obj)
m = m.filter(ImageFilter.GaussianBlur(2.5))                                                                      # feather
o = b.convert('RGBA'); o.putalpha(m)
o.save(out, quality=88, method=4)
cov = sum(m.getdata()) / (255 * m.size[0] * m.size[1])
print(f'overlay {out}: covers {cov * 100:.1f}% of the frame' + (' (masked)' if mask_p else ''))
