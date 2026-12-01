"""Compose review sheets from the sandboxed furniture studio's PNG captures."""

import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

COLOR = {
    'background': '#f0ece5',
    'ink': '#282723',
    'secondary': '#5c564d',
    'picked': '#4c5f48',
    'cut': '#836358',
}


def font(size, bold=False):
    return ImageFont.truetype('DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf', size)


def fit_label(draw, label, width, size):
    while size > 9 and draw.textlength(label, font=font(size, True)) > width:
        size -= 1
    return font(size, True)


def sheet(entries, directory, target, mode, picked):
    phone = mode == 'phone'
    short = mode == 'shortlist'
    cols, width, gap, height = (2, 390, 8, 144) if phone else (6, 1460, 14, 210)
    inset = 12 if phone else 26
    head = 86 if phone else 112
    tile = (width - inset * 2 - gap * (cols - 1)) // cols
    rows = (len(entries) + cols - 1) // cols
    canvas = Image.new('RGB', (width, head + rows * (height + gap) + inset), COLOR['background'])
    draw = ImageDraw.Draw(canvas)
    title = {'phone': 'Decor on phone', 'shortlist': 'Decor shortlist', 'desktop': 'Selected decor'}[mode]
    draw.text((inset, 19), title, fill=COLOR['ink'], font=font(26 if phone else 39, True))
    subtitle = f'{len(entries)} models  /  ' + ('LOD50' if phone else 'Full resolution')
    draw.text((inset, 57 if phone else 69), subtitle, fill=COLOR['secondary'], font=font(13 if phone else 16))
    for i, entry in enumerate(entries):
        key = entry['key']
        x = inset + i % cols * (tile + gap)
        y = head + i // cols * (height + gap)
        pic = directory / (key + ('-lod50' if phone else '') + '.png')
        with Image.open(pic) as captured:
            image = captured.convert('RGB')
        image.thumbnail((tile, height - 38), Image.Resampling.LANCZOS)
        draw.rectangle((x, y, x + tile, y + height), fill='#faf8f3')
        canvas.paste(image, (x + (tile - image.width) // 2, y + (height - 38 - image.height) // 2))
        label = key.removeprefix('dc_').replace('_', ' ')
        draw.text((x + 7, y + height - 34), label, fill=COLOR['ink'],
                  font=fit_label(draw, label, tile - 14, 12 if phone else 14))
        status = ('Selected' if key in picked else 'Cut') if short else f'{entry["tris50" if phone else "tris"]:,} tris'
        color = COLOR['picked' if key in picked else 'cut'] if short else COLOR['secondary']
        draw.text((x + 7, y + height - 17), status, fill=color, font=font(10))
    canvas.save(target, optimize=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=['shortlist', 'desktop', 'phone'])
    parser.add_argument('manifest', type=Path)
    parser.add_argument('captures', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--picks', type=Path)
    args = parser.parse_args()
    entries = json.loads(args.manifest.read_text())
    picked = set(json.loads(args.picks.read_text())) if args.picks else {entry['key'] for entry in entries}
    sheet(entries, args.captures, args.output, args.mode, picked)


if __name__ == '__main__':
    main()
