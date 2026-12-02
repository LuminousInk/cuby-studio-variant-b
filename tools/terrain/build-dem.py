#!/usr/bin/env python3
"""Bake the generic Palisades terrain. Requires NumPy, SciPy and Pillow locally."""
import argparse
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen
import zlib

import numpy as np
from PIL import Image
from scipy import ndimage

SERVICE = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer"
ORIGIN = (34.0459, -118.5264)
BOUNDS = (-118.558932, 34.018855, -118.493868, 34.072945)
EXTENT = 6000
SIZE = 512
VERTICAL_SCALE = 0.01
ROOT = Path(__file__).resolve().parents[2]


def elevation_export(bounds, side, geographic=True):
    """Build a National Map floating-point DEM request for a WGS84 window."""
    params = {
        "bbox": ",".join(map(str, bounds)),
        "bboxSR": "4326",
        "size": f"{side},{side}",
        "format": "tiff",
        "pixelType": "F32",
        "f": "image",
    }
    if geographic:
        params.update(imageSR="4326", adjustAspectRatio="false")
    return params


def source_raster(raw_dir, resolution):
    """Request elevation values in a WGS84 float GeoTIFF using Esri exportImage."""
    if raw_dir.resolve().is_relative_to(ROOT):
        raise ValueError("Raw elevation must be stored outside the repository")
    raw_dir.mkdir(parents=True, exist_ok=True)
    side = EXTENT // resolution
    params = elevation_export(BOUNDS, side, geographic=resolution == 10)
    url = f"{SERVICE}/exportImage?{urlencode(params)}"
    cache = raw_dir / f"export-{resolution}.tif"
    if not cache.exists():
        with urlopen(url, timeout=60) as response:
            payload = response.read()
        if payload[:4] not in (b"II*\0", b"MM\0*"):
            raise ValueError("The elevation service did not return a TIFF")
        cache.write_bytes(payload)
    with Image.open(cache) as image:
        if image.mode != "F" or image.size != (side, side):
            raise ValueError(f"Expected a {side} × {side} float elevation raster")
        west, north = image.tag_v2[33922][3:5]
        dx, dy = image.tag_v2[33550][:2]
        if resolution == 10 and not np.allclose((west, north - dy * side, west + dx * side, north),
                           BOUNDS, atol=1e-6, rtol=0):
            raise ValueError("Unexpected GeoTIFF bounds")
        return np.array(image), (west, north, dx, dy)


def process(raw, coarse, coarse_grid):
    # Some 10 m image-server tiles contain unmarked no-data values offshore.
    # Use the same service's 30 m export to recover those cells and the sea mask.
    west, north, dx, dy = coarse_grid
    left, bottom, right, top = BOUNDS
    pos = (np.arange(raw.shape[0]) + 0.5) / raw.shape[0]
    east_m = 6378137 * np.deg2rad(left + (right - left) * pos)
    north_m = 6378137 * np.arcsinh(np.tan(np.deg2rad(top - (top - bottom) * pos)))
    grid = np.meshgrid((north - north_m) / dy - 0.5, (east_m - west) / dx - 0.5, indexing="ij")
    reference = ndimage.map_coordinates(coarse, grid, order=1, mode="nearest")
    safe = np.where(np.isfinite(raw), raw, np.inf)
    valid = np.abs(safe.astype("f8") - reference) < 32
    raw = np.where(valid & (reference > 0.9), raw, reference)
    # Identify the ocean by flood-filling the at-sea-level cells from the window edge.
    edge = np.ones(raw.shape, dtype=bool)
    edge[1:-1, 1:-1] = False
    tidal = raw <= 0.7
    ocean = ndimage.binary_propagation(edge & tidal, mask=tidal)
    raw = np.where(ocean, 0, raw)
    # Smooth bare-earth noise at about 8 m and resample pixel centres to the output grid.
    coords = (np.arange(SIZE) + 0.5) * raw.shape[0] / SIZE - 0.5
    grid = np.meshgrid(coords, coords, indexing="ij")
    heights = ndimage.map_coordinates(ndimage.gaussian_filter(raw, 0.85), grid, order=1, mode="nearest")
    coast = ndimage.map_coordinates(ocean, grid, order=0, mode="nearest")
    heights = np.where(coast, 0, np.maximum(heights, 0))
    south, east = np.gradient(heights, EXTENT / SIZE)
    slope = np.hypot(east, south)
    # Positive local topographic position difference follows draws and drainage channels.
    drainage = np.clip((ndimage.gaussian_filter(heights, 3.6) - heights - 0.45) / 7, 0, 1)
    return heights, coast, slope, drainage, east, south


def pack_dem(heights, coast, slope=None, drainage=None):
    """Encode a 6 km far-field plane for the shared runtime decoder."""
    if slope is None:
        south, east = np.gradient(heights, EXTENT / SIZE)
        slope = np.hypot(east, south)
    if drainage is None:
        drainage = np.clip((ndimage.gaussian_filter(heights, 3.6) - heights - 0.45) / 7, 0, 1)
    elevation = np.rint(heights / VERTICAL_SCALE)
    if elevation.max() > np.iinfo(np.uint16).max:
        raise ValueError("Height scale would overflow uint16")
    packed_slope = np.rint(np.minimum(slope, 1.5) * (255 / 1.5)).astype("u1")
    packed_coast = np.rint(drainage * 127).astype("u1") | (coast.astype("u1") << 7)
    payload = elevation.astype("<u2").tobytes() + packed_slope.tobytes() + packed_coast.tobytes()
    return b"PDEM" + SIZE.to_bytes(2, "little") + zlib.compress(payload, 9)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw-dir", type=Path, default=Path("/home/user/dem-raw"))
    parser.add_argument("--preview", type=Path)
    args = parser.parse_args()
    raw, _ = source_raster(args.raw_dir, 10)
    coarse, coarse_grid = source_raster(args.raw_dir, 30)
    heights, coast, slope, drainage, east, south = process(raw, coarse, coarse_grid)
    binary = pack_dem(heights, coast, slope, drainage)
    if len(binary) > 700_000:
        raise ValueError(f"Processed heightfield exceeds budget: {len(binary)} bytes")
    out = ROOT / "live/public/assets/terrain"
    out.mkdir(parents=True, exist_ok=True)
    (out / "palisades-dem.bin").write_bytes(binary)
    (out / "palisades-dem.json").write_text(json.dumps({
        "credit": "USGS 3DEP, public domain",
        "source": SERVICE,
        "origin": {"latitude": ORIGIN[0], "longitude": ORIGIN[1]},
        "boundsWgs84": BOUNDS,
        "extentMeters": [EXTENT, EXTENT],
        "samples": [SIZE, SIZE],
        "rowOrder": "north to south, west to east in each row, cell centres",
        "verticalScaleMeters": VERTICAL_SCALE,
        "seaLevelMeters": 0,
        "format": "PDEM, uint16le side, zlib planes: uint16le elevations, uint8 slopes (0–1.5 m/m), uint8 ocean flag (bit 7) and drainage (bits 0–6)",
    }, ensure_ascii=False, indent=2) + "\n")
    if args.preview:
        tint = np.minimum(heights / 430, 1)[..., None]
        sun = (1 + 0.5 * east + 0.75 * south) / np.sqrt(1 + slope**2)
        rgb = (np.array([105, 119, 78]) + tint * [75, 45, 39])
        rgb *= (0.32 + 0.62 * np.clip(sun, 0, 1.3) - drainage * 0.13)[..., None]
        rgb[coast] = [69, 105, 125]
        args.preview.parent.mkdir(parents=True, exist_ok=True)
        Image.fromarray(np.uint8(np.clip(rgb, 0, 255))).save(args.preview)
    print(f"{SIZE} × {SIZE}, {len(binary):,} bytes, {heights.max():.1f} m peak")


if __name__ == "__main__":
    main()
