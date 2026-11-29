# Rebuild the wall finish PBR atlas with Pillow, NumPy and SciPy.
# Original finish recipes and outputs are dedicated to the public domain under CC0 1.0.
from io import BytesIO
from pathlib import Path
from struct import unpack_from

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

LIVE = Path(__file__).resolve().parent.parent / "live"
SIZE = 512
Y, X = np.mgrid[:SIZE, :SIZE] / SIZE
V = 1 - Y
RNG = np.random.default_rng(8871)


def noise(nx, ny=None, x=X, y=Y):
    """Periodic cubic noise, with independent horizontal and vertical scales."""
    ny = nx if ny is None else ny
    grid = RNG.normal(0, 0.45, (ny, nx))
    return np.clip(map_coordinates(grid, [y * ny, x * nx], order=3, mode="grid-wrap"), -1, 1)


def ramp(lo, hi, value):
    t = np.clip((value - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def scan(name, channel, transpose=False):
    pack = (LIVE / "public/assets/tex" / f"{name}.bin").read_bytes()
    lengths = unpack_from("<III", pack)
    index = ("color", "normal", "arm").index(channel)
    offset = 12 + sum(lengths[:index])
    with Image.open(BytesIO(pack[offset:offset + lengths[index]])) as source:
        im = source.convert("RGB").resize((SIZE, SIZE), Image.Resampling.LANCZOS)
        if transpose:
            im = im.transpose(Image.Transpose.ROTATE_90)
        return np.asarray(im) / 255


def rgb(hex_color):
    return np.array([int(hex_color[i:i + 2], 16) for i in (0, 2, 4)]) / 255


def color(hex_color, brightness=1):
    return np.asarray(brightness)[..., None] * rgb(hex_color)


def mix(a, b, t):
    return a + (b - a) * np.asarray(t)[..., None]


def image(data):
    return Image.fromarray(np.uint8(np.clip(data * 255 + 0.5, 0, 255)))


atlas = Image.new("RGB", (6 * SIZE, 6 * SIZE))


def add(index, albedo, height, rough, ao=1, metal=0, scan_normal=None, clamp_y=False):
    # Height derivatives in tangent space, with OpenGL green pointing up the wall.
    dx = (np.roll(height, 1, axis=1) - np.roll(height, -1, axis=1)) * SIZE / 2
    dy = np.gradient(height, axis=0) * SIZE if clamp_y else (
        (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * SIZE / 2
    )
    if scan_normal is not None:
        dx += scan_normal[:, :, 0]
        dy += scan_normal[:, :, 1]
    tangent = np.stack([dx, dy, np.ones_like(dx)], axis=-1)
    normal = tangent / np.linalg.norm(tangent, axis=-1, keepdims=True) * 0.5 + 0.5
    arm = np.stack(np.broadcast_arrays(ao, rough, metal, X)[:3], axis=-1)
    col, row = index % 2 * 3, index // 2
    for offset, data in enumerate((albedo, normal, arm)):
        atlas.paste(image(np.broadcast_to(data, (SIZE, SIZE, 3))), ((col + offset) * SIZE, row * SIZE))


# Heritage limewash and polished plasters. Distorted, overlapping strokes give
# larger-scale tonal variation while the plaster scan supplies the fine grain.
fine = noise(128)
plaster = scan("plaster", "color").mean(axis=2)
plaster_normal = scan("plaster", "normal") * 2 - 1
plaster_grain = (plaster - plaster.mean()) * 0.28
warp = noise(4)
strokes = noise(5, 10, X + 0.12 * noise(3), Y + 0.15 * warp + 0.1 * np.sin(X * 2 * np.pi))
cloud = noise(4) * 0.54 + strokes * 0.28 + noise(15) * 0.11
add(0, color("f1f1f1", 0.835 + cloud * 0.072 + plaster_grain * 1.65 + fine * 0.016),
    0.00067 * strokes + 0.00025 * fine, 0.88 + cloud * 0.08, scan_normal=plaster_normal * 0.7)
sweep = noise(4, 13, X + 0.14 * warp, Y + 0.09 * np.sin(X * np.pi * 2) + 0.06 * noise(6))
polish = ramp(-0.37, 0.45, sweep * 0.5 + cloud)
add(1, color("dbd0ba", 0.94 + polish * 0.075 + plaster_grain * 0.44),
    sweep * 0.00092 + fine * 0.00013, 0.50 - polish * 0.18, scan_normal=plaster_normal * 0.32)
smooth = noise(6, 9, X + 0.09 * warp, Y + 0.07 * noise(5))
add(2, color("cfc2a6", 0.984 + smooth * 0.048 + cloud * 0.032 + plaster_grain * 0.46),
    smooth * 0.00085 + fine * 0.00012, 0.37 + smooth * 0.14, scan_normal=plaster_normal * 0.30)
cement = scan("concrete", "color").mean(axis=2)
cement_grain = (cement - cement.mean()) * 0.25
pits = ramp(0.46, 0.81, noise(105))
add(3, color("b4b0a6", 0.93 + cloud * 0.17 + cement_grain - 0.12 * pits),
    0.0016 * strokes - 0.0009 * pits + fine * 0.0002, 0.65 + cloud * 0.12, 1 - 0.20 * pits,
    scan_normal=(scan("concrete", "normal") * 2 - 1) * 0.68)

# Horizontal natural weft and a fine linen warp, with slightly irregular
# fibres and quiet seams between the hanging lengths.
weft_row = Y * 92 + 0.16 * noise(11, 39)
weft = (np.cos(weft_row * 2 * np.pi) * 0.5 + 0.5) ** 2
warp_thread = (np.cos((X * 61 + 0.14 * noise(32, 10)) * 2 * np.pi) * 0.5 + 0.5) ** 3
strand = noise(12, 94)
jute = scan("jute", "color").mean(axis=2)
hanging_seam = ramp(0.008, 0.001, np.minimum(X, 1 - X))
weave = weft * (0.83 + 0.17 * strand) + warp_thread * 0.19
add(4, color("ddc9a6", 0.87 + 0.18 * weave + 0.07 * strand + 0.16 * (jute - jute.mean()) - 0.07 * hanging_seam),
    0.00085 * weave, 0.84 + 0.1 * weave, 0.92 + 0.08 * weave,
    scan_normal=(scan("jute", "normal") * 2 - 1) * 0.23)

# Use the photographed veneer grain inside physically shaped oak slats and
# walnut flutes. Longitudinal grain runs up both panels.
def grain(name):
    wood = scan(name, "color", transpose=True)
    if np.abs(np.diff(wood, axis=1)).mean() < np.abs(np.diff(wood, axis=0)).mean():
        wood = np.rot90(wood)
    value = wood.mean(axis=2)
    return value / value.mean()


across = X * 20
slat_edge = np.abs(across % 1 - 0.5)
slat = ramp(0.44, 0.36, slat_edge)
oak = grain("white_oak_veneer")
oak_tone = noise(20, 2, (np.floor(across) + 0.5) / 20, Y) * 0.13
add(5, mix(rgb("29221c"), color("bf966b", 0.49 + 0.53 * oak + oak_tone), slat),
    0.011 * slat + 0.0007 * oak, 0.87 - slat * 0.28, 0.51 + 0.49 * slat)
flute = (0.5 + 0.5 * np.cos(X * 20 * np.pi * 2)) ** 0.67
walnut = grain("walnut_veneer")
add(6, color("886047", (0.48 + 0.53 * walnut) * (0.65 + 0.35 * flute)),
    0.006 * flute + 0.00055 * walnut, 0.53 + (1 - flute) * 0.23, 0.71 + 0.29 * flute)

# 2.8 m of wall mapped from the finished floor. The chair rail is at 1.06 m.
metres = V * 2.8
lower = 1 - ramp(1.049, 1.055, metres)
rail = ramp(0.975, 0.99, metres) - ramp(1.059, 1.065, metres)
bevel = ramp(1.000, 1.014, metres) - ramp(1.034, 1.055, metres)
stile = ramp(0.08, 0.115, np.abs(X % 0.5 - 0.25))
panel = np.maximum(stile, 1 - ramp(0.14, 0.174, metres)) * (1 - ramp(0.91, 0.955, metres))
paint = mix(color("e9e1d3", 0.988 + 0.028 * cloud), color("c7c2ad", 0.95 + 0.05 * panel), lower)
under_rail = ramp(0.940, 0.969, metres) * (1 - ramp(0.978, 0.988, metres))
add(7, mix(paint, color("d6d0bd", 0.95 + 0.082 * bevel), rail),
    (0.004 + 0.006 * panel) * lower + 0.005 * rail + 0.009 * bevel + fine * 0.000085,
    0.83 - lower * 0.33 - 0.11 * bevel,
    1 - 0.15 * lower * (1 - panel) - 0.14 * under_rail - 0.10 * rail * (1 - bevel), clamp_y=True)

# Hand-cut zellige: irregular edges, varied glaze pooling, and ten-by-ten
# individual tile tones at 90 mm per tile.
count = 10
tx = X * count + noise(7, 21) * 0.038
ty = Y * count + noise(23, 7) * 0.036
cell_x, cell_y = np.floor(tx).astype(int) % count, np.floor(ty).astype(int) % count
fx, fy = tx % 1 - 0.5, ty % 1 - 0.5
edge_distance = 0.5 - np.maximum(np.abs(fx), np.abs(fy))
tile = ramp(0.010, 0.053, edge_distance)
glaze = ramp(0.035, 0.12, edge_distance)
tones = RNG.normal(0, 0.048, (count, count)).clip(-0.13, 0.13)[cell_y, cell_x]
shift = RNG.uniform(-0.12, 0.12, (count, count))[cell_y, cell_x]
clay = mix(color("679689", 0.98 + cloud * 0.13), color("8ca589", 1.02 + cloud * 0.14), 0.27 + shift)
tile_color = clay * (0.88 + 0.12 * glaze + tones + noise(49) * 0.033)[..., None]
tilt = RNG.uniform(-0.0018, 0.0018, (2, count, count))[:, cell_y, cell_x]
add(8, mix(color("a9aca1", 0.97 + 0.08 * fine), tile_color, tile),
    tile * (0.0035 + (0.52 - fx ** 2 - fy ** 2) * 0.004 + tilt[0] * fx + tilt[1] * fy + noise(23) * 0.0018),
    0.89 - tile * (0.65 + 0.13 * glaze + shift * 0.22), 0.79 + tile * 0.21)

# Patina is a matte dielectric over reflective copper. Brass foil stays
# metallic, with fine directional marks and subtle overlapping foil seams.
verdigris = ramp(-0.46, 0.34, noise(9) * 0.73 + noise(32) * 0.28 + cloud * 0.60)
copper = color("bf7b59", 0.97 + cloud * 0.35 + fine * 0.09)
patina = mix(color("396f67", 0.88 + noise(43) * 0.15), color("86a490", 1.04 + noise(22) * 0.21),
             ramp(0.19, 0.94, verdigris))
add(9, mix(copper, patina, verdigris),
    0.0013 * verdigris + 0.00045 * fine, 0.26 + 0.55 * verdigris, 1 - 0.15 * verdigris, 0.99 - 0.97 * verdigris)
brush = noise(220, 4) * 0.58 + noise(145, 7) * 0.25
foil_x = X * 4 + noise(9, 26) * 0.013
foil_y = Y * 4 + noise(26, 9) * 0.013
foil_cells = RNG.uniform(-0.075, 0.075, (4, 4))
foil = foil_cells[np.floor(foil_y).astype(int) % 4, np.floor(foil_x).astype(int) % 4]
seam = 1 - ramp(0, 0.015, 0.5 - np.maximum(np.abs(foil_x % 1 - 0.5), np.abs(foil_y % 1 - 0.5)))
add(10, color("d2a966", 0.98 + brush * 0.17 + foil - seam * 0.058 + cloud * 0.12),
    0.00046 * brush - seam * 0.00033 + cloud * 0.001, 0.34 + 0.19 * brush + 0.15 * seam, 1, 0.98)

# Antique mirror: a reflective silver layer interrupted by clusters of
# black desilvering and a few clouded patches.
stain = ramp(0.15, 0.7, noise(30) * (0.3 + 1.03 * ramp(-0.40, 0.60, noise(7))) + 0.16 * fine)
silver = color("e8e3d8", 0.99 + noise(5) * 0.07)
add(11, mix(silver, color("433d36", 1 + fine * 0.22), stain),
    noise(9) * 0.0007 + 0.00027 * stain, 0.075 + stain * 0.72, 1, 0.98 - stain * 0.74)

atlas.save(LIVE / "public/assets/tex/wall-finishes.webp", lossless=True, method=6)
