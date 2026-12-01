"""Assemble the configurator's two-frame landing WebP."""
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
work = args.work or args.output.parent
work.mkdir(parents=True, exist_ok=True)
with TemporaryDirectory(prefix='.landing-', dir=work) as scratch:
    partial = Path(scratch) / args.output.name
    strip.save(partial, 'WEBP', quality=84, method=6)
    partial.replace(args.output)
