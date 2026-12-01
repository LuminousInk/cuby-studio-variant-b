"""Assemble the landing strip and the app's lightweight hero WebP."""
import argparse
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('hero', type=Path)
parser.add_argument('alternate', type=Path)
parser.add_argument('output', type=Path)
parser.add_argument('work', nargs='?', type=Path)
args = parser.parse_args()

size = (1440, 810)
strip = Image.new('RGB', (size[0], size[1] * 2))
for index, path in enumerate((args.hero, args.alternate)):
    with Image.open(path) as image:
        strip.paste(image.convert('RGB').resize(size, Image.Resampling.LANCZOS), (0, size[1] * index))
hero = strip.crop((0, 0, *size)).resize((1280, 720), Image.Resampling.LANCZOS)
hero_output = args.output.with_stem(args.output.stem + '-hero')
work = args.work or args.output.parent
work.mkdir(parents=True, exist_ok=True)
with TemporaryDirectory(prefix='.landing-', dir=work) as scratch:
    partial = Path(scratch) / args.output.name
    strip.save(partial, 'WEBP', quality=84, method=6)
    partial.replace(args.output)
    partial_hero = Path(scratch) / hero_output.name
    hero.save(partial_hero, 'WEBP', quality=74, method=6)
    partial_hero.replace(hero_output)
