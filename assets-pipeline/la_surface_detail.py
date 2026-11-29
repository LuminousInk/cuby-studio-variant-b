"""Generate the original periodic normal and ARM maps used by LA Rebuild (CC0 1.0)."""

from io import BytesIO
from pathlib import Path
from struct import pack, unpack_from

import numpy as np
from PIL import Image


SIZE = 512
Y, X = np.mgrid[:SIZE, :SIZE] / SIZE
RNG = np.random.default_rng(17307)
DESTINATION = Path(__file__).resolve().parents[1] / "live/public/assets/tex"


def noise(nx, ny):
    """Smooth noise with the same value and slope across opposing tile boundaries."""
    grid = RNG.uniform(-1, 1, (ny, nx))
    xx, yy = X * nx, Y * ny
    ix, iy = xx.astype(int), yy.astype(int)
    fx, fy = xx - ix, yy - iy
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    x_next, y_next = (ix + 1) % nx, (iy + 1) % ny
    a = grid[iy, ix] * (1 - fx) + grid[iy, x_next] * fx
    b = grid[y_next, ix] * (1 - fx) + grid[y_next, x_next] * fx
    return a * (1 - fy) + b * fy


def webp(rgb):
    result = BytesIO()
    pixels = np.uint8(np.clip(rgb * 255 + 0.5, 0, 255))
    Image.fromarray(pixels).save(result, "WEBP", lossless=True, method=6)
    return result.getvalue()


def write_maps(name, height, roughness, color=None):
    dx = (np.roll(height, 1, axis=1) - np.roll(height, -1, axis=1)) * SIZE / 2
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * SIZE / 2
    normals = np.stack((dx, dy, np.ones_like(dx)), axis=-1)
    normals /= np.linalg.norm(normals, axis=-1, keepdims=True)
    arm = np.stack((np.ones_like(roughness), roughness, np.zeros_like(roughness)), axis=-1)
    payloads = (webp(color) if color is not None else b"", webp(normals * 0.5 + 0.5), webp(arm))
    (DESTINATION / f"{name}.bin").write_bytes(pack("<III", *map(len, payloads)) + b"".join(payloads))


def stone():
    grain = noise(120, 140)
    bedding = noise(13, 51)
    pores = np.clip((noise(69, 105) - 0.17) / 0.75, 0, 1) ** 2
    write_maps("honed_stone_detail", 0.0004 * grain + 0.00024 * bedding - 0.0016 * pores,
               0.56 + 0.06 * bedding + 0.27 * pores + 0.06 * grain)
    polish = noise(12, 17)
    write_maps("polished_stone_detail", 0.0002 * grain + 0.00012 * polish,
               0.32 + 0.11 * polish + 0.045 * grain)


def boucle():
    # The offset warp and weft describe clusters of looped yarn on a 15 cm tile.
    x = (X * 36 + 0.35 * noise(29, 27)) % 1 - 0.5
    y = (Y * 34 + 0.37 * noise(23, 31)) % 1 - 0.5
    radius = np.hypot(x + 0.36 * y, y * 1.24)
    loop = np.exp(-((radius - 0.265) / 0.115) ** 2)
    fibres = noise(169, 154)
    height = 0.0027 * loop + 0.00028 * fibres
    brightness = 0.79 + 0.20 * loop + 0.033 * fibres
    write_maps("boucle_detail", height, 0.82 + 0.14 * loop + 0.034 * fibres,
               np.repeat(brightness[..., None], 3, axis=2))


def oak():
    # Derive relief from the existing grain, filtering out broad albedo changes.
    source = (DESTINATION / "oak_floor.bin").read_bytes()
    color_bytes = unpack_from("<I", source)[0]
    with Image.open(BytesIO(source[12:12 + color_bytes])) as image:
        luminance = np.asarray(image.convert("L").resize((SIZE, SIZE), Image.Resampling.LANCZOS)) / 255
    local = luminance.copy()
    for axis in (0, 1):
        local = (np.roll(local, -4, axis=axis) + 2 * local + np.roll(local, 4, axis=axis)) * 0.25
    grain = luminance - local
    write_maps("oak_floor_detail", grain * 0.013, 0.58 - np.clip(grain * 1.4, -0.13, 0.13) + 0.035 * noise(17, 63))


if __name__ == "__main__":
    stone()
    boucle()
    oak()
