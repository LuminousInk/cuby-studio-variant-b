#!/usr/bin/env python3
"""Check the contrast of 780 × 1328 phone captures below the header and above the dock."""

import argparse
from pathlib import Path

from PIL import Image


def percentiles(path):
    with Image.open(path) as image:
        scale = image.height / 1328
        scene = image.crop((0, round(200 * scale), image.width, round(1030 * scale))).convert("RGB")
        luminance = scene.convert("L", (0.2126, 0.7152, 0.0722, 0))
    histogram = luminance.histogram()
    ranks = [round((sum(histogram) - 1) * q) for q in (0.01, 0.50, 0.99)]
    result = []
    pixels = 0
    for value, count in enumerate(histogram):
        pixels += count
        while ranks and pixels > ranks[0]:
            result.append(value)
            ranks.pop(0)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("frames", type=Path, nargs="+")
    parser.add_argument("--report-only", action="store_true")
    args = parser.parse_args()
    failed = False
    for path in args.frames:
        p1, median, p99 = percentiles(path)
        passes = p1 < 20 and p99 > 240
        print(f"{path.name}  p1={p1}  median={median}  p99={p99}  {'PASS' if passes else 'FAIL'}")
        failed |= not passes
    return int(failed and not args.report_only)


if __name__ == "__main__":
    raise SystemExit(main())
