#!/usr/bin/env python3
"""Bake public NAIP colour/cover and 3DEP object heights for the offline renderer."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import json
import math
from pathlib import Path
import re
import struct
from urllib.parse import urlencode
from urllib.request import Request, urlopen
import zlib

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parents[2]
NAIP = 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer'
BASEMAP = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer'
NLCD = 'https://www.mrlc.gov/geoserver/mrlc_display/NLCD_2021_Land_Cover_L48/wms'
EPT = 'https://s3-us-west-2.amazonaws.com/usgs-lidar-public'
EXTENT = 6000
SIDE = 256
LIDAR_HALF = 760
CELL = 2
# Longitude, latitude, 3DEP project. These are generic landscape references.
REFERENCES = {
    'palisades': (-118.5264, 34.0459, 'CA_LosAngeles_1_B23'),
    'aspen': (-106.984, 38.878, 'CO_WestCentral_2019'),
    'sonoran': (-111.858, 33.76, 'AZ_MaricopaPinal_1_2020'),
    'ranch': (-118.792, 34.119, 'CA_LosAngeles_1_B23'),
}
# NLCD 2021 land-cover legend (sRGB map palette).
LAND_CLASSES = np.array([11, 12, 21, 22, 23, 24, 31, 41, 42, 43, 52, 71, 81, 82, 90, 95])
LAND_COLORS = np.array([
    (70, 107, 159), (209, 222, 248), (222, 197, 197), (217, 146, 130), (235, 0, 0), (171, 0, 0),
    (179, 172, 159), (104, 171, 95), (28, 95, 44), (181, 197, 143), (204, 184, 121),
    (223, 223, 194), (220, 217, 57), (171, 108, 40), (184, 217, 235), (108, 159, 184),
])


def fetch(raw, name, url, params=None):
    cache = raw / name
    if not cache.is_file():
        if params:
            url += '?' + urlencode(params)
        request = Request(url, headers={'User-Agent': 'OfflineLandscapeBake/1.0'})
        with urlopen(request, timeout=40) as response:
            data = response.read()
        pending = cache.with_suffix(cache.suffix + '.tmp')
        pending.write_bytes(data)
        pending.replace(cache)
    return cache


def geographic_frame(lon, lat):
    return np.array([111195 * math.cos(math.radians(lat)), -111195]), np.array([lon, lat])


def bounds(scale, origin, half):
    return np.r_[origin - half / np.abs(scale), origin + half / np.abs(scale)]


def image(path, shape, mode='RGB', resampling=Image.Resampling.BILINEAR):
    with Image.open(path) as src:
        if min(src.size) < 128:
            raise ValueError('Incomplete imagery raster')
        return np.asarray(src.convert(mode).resize(shape, resampling))


def ortho(raw, bbox):
    extent = ','.join(f'{v:.9f}' for v in bbox)
    params = dict(bbox=extent, bboxSR=4326, imageSR=4326, format='jpg', f='image')
    try:
        path = fetch(raw, 'naip.jpg', NAIP + '/exportImage', dict(params, size='768,768', adjustAspectRatio='false'))
        rgb = image(path, (768, 768))
        if np.std(rgb) < 7 or (rgb.max(axis=2) < 5).mean() > 0.75:
            raise ValueError('Insufficient NAIP image coverage')
        return rgb, 'USGS NAIP ImageServer'
    except (OSError, ValueError):
        # Export Map fits a requested aspect ratio in degrees. Match the bbox
        # ratio, then resample to the square metre grid used by the renderer.
        width = round(768 * (bbox[2] - bbox[0]) / (bbox[3] - bbox[1]))
        path = fetch(raw, 'imagery-only.jpg', BASEMAP + '/export', dict(params, size=f'{width},768'))
        rgb = image(path, (768, 768))
        if np.std(rgb) < 7 or (rgb.max(axis=2) < 5).mean() > 0.75:
            raise ValueError('Insufficient National Map image coverage')
        return rgb, 'USGS Imagery Only MapServer'


def cover_classes(raw, bbox, side):
    params = dict(service='WMS', version='1.1.1', request='GetMap', layers='mrlc_display:NLCD_2021_Land_Cover_L48',
                  styles='', srs='EPSG:4326', bbox=','.join(f'{v:.9f}' for v in bbox), width=side, height=side,
                  format='image/png', transparent='true')
    try:
        path = fetch(raw, 'nlcd.png', NLCD, params)
        rgba = image(path, (side, side), 'RGBA', Image.Resampling.NEAREST)
    except (OSError, ValueError):
        return np.zeros((side, side), dtype='u1')
    classes = np.zeros((side, side), dtype='u1')
    colours = rgba[..., :3].astype('i2')
    for code, rgb in zip(LAND_CLASSES, LAND_COLORS, strict=True):
        close = np.max(np.abs(colours - rgb), axis=2) <= 6
        classes[(rgba[..., 3] > 0) & close] = code
    return classes


def colour_and_cover(rgb, land):
    rgb = rgb.astype('f4') / 255
    red, green, blue = rgb.transpose(2, 0, 1)
    luma = rgb @ np.array([0.27, 0.62, 0.11], dtype='f4')
    water = (land == 11) | ((blue > red * 1.22) & (blue > green * 1.06))
    valid = ~water & (luma > 0.04)
    forest = np.isin(land, [41, 42, 43, 90])
    field = np.isin(land, [71, 81, 82, 95])
    developed = np.isin(land, [22, 23, 24])
    barren = (land == 31) | (land == 12)
    # RGB greenness picks up street trees and gaps within 30 m land-cover cells.
    green_fraction = np.clip((green - 0.50 * (red + blue) + 0.018) * 7.8, 0, 1)
    dark = np.clip((0.56 - luma) * 2, 0, 1)
    veg = np.clip(green_fraction * (0.40 + 0.48 * dark) + 0.30 * forest + 0.12 * (land == 52) + 0.10 * field, 0, 1)
    veg *= np.where(developed, 0.67, np.where(barren, 0.36, 1)) * valid
    # Bake broad palette weights instead of transporting photographic detail or shadows.
    rock = np.clip(barren * 0.68 + (red - green) * 2.25 + luma * 0.28, 0, 0.80) * (1 - veg)
    paving = developed * (0.32 + 0.35 * np.isin(land, [23, 24])) * (1 - veg)
    dry = np.array([153, 136, 100], dtype='f4')
    albedo = dry + veg[..., None] * (np.array([67, 83, 54]) - dry) + rock[..., None] * (np.array([171, 141, 116]) - dry)
    albedo += paving[..., None] * (np.array([118, 110, 102]) - dry)
    centre = np.median(luma[valid]) if valid.any() else 0.4
    albedo *= (1 + np.clip((luma - centre) * 0.48, -0.15, 0.18))[..., None]
    # Fill across water before blurring. A separate confidence channel fades the tint at the shore.
    nearest = ndi.distance_transform_edt(~valid, return_distances=False, return_indices=True)
    albedo = albedo[tuple(nearest)] if valid.any() else np.broadcast_to(dry, rgb.shape)
    merged = np.dstack((albedo, 255 * veg, 255 * valid))
    merged = ndi.gaussian_filter(merged, (3.0, 3.0, 0), mode='nearest')
    return np.uint8(np.rint(np.clip(merged.reshape(SIDE, 3, SIDE, 3, 5).mean(axis=(1, 3)), 0, 255)))


def ept_tiles(raw, project, bbox):
    from pyproj import Transformer

    base = f'{EPT}/{project}'
    meta = json.loads(fetch(raw, 'ept.json', base + '/ept.json').read_bytes())
    if meta['srs']['horizontal'] != '3857' or meta['dataType'] != 'laszip':
        raise ValueError('Unsupported USGS Entwine point tile encoding')
    tx = Transformer.from_crs(4326, 3857, always_xy=True)
    west, south = tx.transform(*bbox[:2]); east, north = tx.transform(*bbox[2:])
    left, bottom, _, right, _, _ = meta['bounds']
    width = right - left
    depth_limit = math.ceil(math.log2(width / meta['span'] / 3.2))

    def intersects(depth, i, j):
        edge = width / (2 ** depth)
        x, y = left + i * edge, bottom + j * edge
        return x < east and x + edge > west and y < north and y + edge > south

    def walk(page):
        url = f'{base}/ept-hierarchy/{page}.json'
        tree = json.loads(fetch(raw, f'hierarchy-{page}.json', url).read_bytes())
        for key, count in tree.items():
            if not re.fullmatch(r'\d+-\d+-\d+-\d+', key):
                raise ValueError('Invalid USGS Entwine tile index')
            depth, i, j, _ = map(int, key.split('-'))
            if depth > depth_limit or not intersects(depth, i, j):
                continue
            if count > 0:
                yield key
            elif count == -1 and key != page:
                yield from walk(key)

    def download(key):
        return fetch(raw, f'{key}.laz', f'{base}/ept-data/{key}.laz')

    with ThreadPoolExecutor(max_workers=4) as pool:
        yield from pool.map(download, walk('0-0-0-0'))


def lidar_rasters(raw, project, scale, origin):
    import laspy
    from pyproj import Transformer

    to_geo = Transformer.from_crs(3857, 4326, always_xy=True)
    side = 2 * LIDAR_HALF // CELL
    dtm = np.full(side * side, np.inf, dtype='f4')
    dsm, classified_tree, classified_roof = [np.full_like(dtm, -np.inf) for _ in range(3)]
    for tile in ept_tiles(raw, project, bounds(scale, origin, LIDAR_HALF)):
        with laspy.open(tile, laz_backend=laspy.LazBackend.Lazrs) as reader:
            for points in reader.chunk_iterator(200_000):
                lon, lat = to_geo.transform(np.asarray(points.x), np.asarray(points.y))
                x, y = np.floor(((np.column_stack([lon, lat]) - origin) * scale + LIDAR_HALF) / CELL).astype('i4').T
                cls = np.asarray(points.classification)
                use = (x >= 0) & (x < side) & (y >= 0) & (y < side) & np.isin(cls, [0, 1, 2, 3, 4, 5, 6]) & ~np.asarray(points.withheld, dtype=bool)
                ix, cls, z = (y[use] * side + x[use]), cls[use], np.asarray(points.z)[use]
                for target, mask, aggregate in [(dtm, cls == 2, np.minimum), (dsm, cls != 2, np.maximum),
                                                (classified_tree, np.isin(cls, [3, 4, 5]), np.maximum),
                                                (classified_roof, cls == 6, np.maximum)]:
                    aggregate.at(target, ix[mask], z[mask])
    dtm = dtm.reshape(side, side)
    good = np.isfinite(dtm)
    if good.mean() < 0.015:
        raise ValueError('Insufficient classified 3DEP ground coverage')
    distance, nearest = ndi.distance_transform_edt(~good, return_indices=True)
    dtm = ndi.gaussian_filter(dtm[tuple(nearest)], 0.65)
    height = lambda raster: np.where(distance <= 6, np.clip(raster.reshape(side, side) - dtm, 0, 60), 0)
    return height(dsm), height(classified_tree), height(classified_roof)


def objects(raw, project, scale, origin, macro, developed):
    above, tree, roof = lidar_rasters(raw, project, scale, origin)
    index = (np.arange(above.shape[0]) + 0.5) * CELL - LIDAR_HALF
    grid = np.meshgrid(*[(index / EXTENT + 0.5) * SIDE - 0.5] * 2, indexing='ij')
    cover = ndi.map_coordinates(macro[..., 3].astype('f4') / 255, grid, order=1)
    land = ndi.map_coordinates(macro[..., 4].astype('f4') / 255, grid, order=1) > 0.75
    # Where surveys leave first returns unclassified, use local roughness and
    # broad vegetation evidence to infer canopy. Keep roofs on class 6 support.
    top = ndi.maximum_filter(above, 3)
    rough = top - ndi.median_filter(above, 3)
    # Many 3DEP surveys publish only ground versus unclassified returns. A roof
    # candidate must form a compact, fairly uniform elevated patch outside canopy.
    roof_points = roof > 2.4
    if not roof_points.any():
        level = ndi.median_filter(above, 3)
        urban = ndi.map_coordinates(developed.astype('f4'), grid, order=1) > 0.35
        roof_points = (above > 2.4) & (above < 18) & (level > 2.2) & (np.abs(above - level) < 1.55) & (cover < 0.46) & urban
    roofs = []
    labels, _ = ndi.label(ndi.binary_closing(roof_points) | roof_points)
    for label, region in enumerate(ndi.find_objects(labels), 1):
        local = (labels[region] == label) & roof_points[region]
        if not 8 <= local.sum() <= 180:
            continue
        row, col = np.where(local)
        cloud = np.column_stack([col + region[1].start, row + region[0].start]) * CELL
        centre = cloud.mean(axis=0)
        _, axes = np.linalg.eigh(np.cov(cloud.T))
        axis = axes[:, 1]
        projection = (cloud - centre) @ np.stack([axis, [-axis[1], axis[0]]], axis=1)
        w, d = np.ptp(projection, axis=0) + CELL
        if min(w, d) < 4 or max(w, d) > 42:
            continue
        h = np.percentile(above[region][local], 85)
        e, s = centre + CELL / 2 - LIDAR_HALF
        if 2.7 <= h <= 20:
            roofs.append((e, s, h, w, d, -math.atan2(axis[1], axis[0])))
    infer = (cover > 0.27) & (rough > 0.9) & (above > 2.2)
    crowns = np.maximum(tree, np.where(infer, above, 0))
    crowns[~land | ndi.maximum_filter(roof_points, 5)] = 0
    peaks = (crowns >= 2.2) & (crowns < 36) & (crowns == ndi.maximum_filter(crowns, 5))
    # Highest peak wins locally. The support around it estimates canopy radius.
    trees = []
    seen = np.zeros(peaks.shape, dtype=bool)
    rows, cols = np.where(peaks)
    for at in np.argsort(-crowns[rows, cols], kind='stable'):
        y, x = int(rows[at]), int(cols[at])
        if seen[y, x] or min(y, x, len(index) - 1 - y, len(index) - 1 - x) < 5:
            continue
        h = float(crowns[y, x])
        support = crowns[y - 3:y + 4, x - 3:x + 4] > h * 0.51
        region, _ = ndi.label(support)
        cells = (region == region[3, 3]).sum()
        if cells < 3 and tree[y, x] == 0:
            continue
        radius = np.clip(CELL * math.sqrt(cells / math.pi), 1.2, 8)
        trees.append((index[x], index[y], h, radius))
        exclusion = max(2, round(radius * 1.2 / CELL))
        seen[y - exclusion:y + exclusion + 1, x - exclusion:x + exclusion + 1] = True
    # Keep spatial spread even where a single woodland supplies most peaks.
    buckets = {}
    for row in trees:
        key = (math.floor(row[0] / 46), math.floor(row[1] / 46))
        bucket = buckets.setdefault(key, [])
        if len(bucket) < 5:
            bucket.append(row)
    trees = [row for bucket in buckets.values() for row in bucket]
    roofs.sort(key=lambda row: math.hypot(*row[:2]))
    return trees[:2400], roofs[:340]


def bake(raw, lon, lat, project):
    raw.mkdir(parents=True, exist_ok=True)
    scale, origin = geographic_frame(lon, lat)
    bbox = bounds(scale, origin, EXTENT / 2)
    rgb, source = ortho(raw, bbox)
    land = cover_classes(raw, bbox, rgb.shape[0])
    macro = colour_and_cover(rgb, land)
    built_cover = np.isin(land, [21, 22, 23, 24]).reshape(SIDE, 3, SIDE, 3).mean(axis=(1, 3))
    trees, roofs = objects(raw, project, scale, origin, macro, built_cover)
    tree_bytes = b''.join(struct.pack('<hhhh', round(x), round(z), round(h * 100), round(r * 100)) for x, z, h, r in trees)
    roof_bytes = b''.join(struct.pack('<hhhhhh', round(x), round(z), round(h * 100), round(w * 100), round(d * 100), round(yaw * 1000))
                         for x, z, h, w, d, yaw in roofs)
    planes = np.ascontiguousarray(macro.transpose(2, 0, 1)).tobytes()
    header = struct.pack('<4sHHHH', b'GND1', SIDE, EXTENT, len(trees), len(roofs))
    encoded = header + zlib.compress(planes + tree_bytes + roof_bytes, 9)
    return encoded, {'imagery': source, 'nlcd_coverage': float((land != 0).mean()), 'canopy': len(trees), 'masses': len(roofs)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--raw-dir', required=True, type=Path)
    parser.add_argument('--site', choices=REFERENCES, action='append')
    args = parser.parse_args()
    if args.raw_dir.resolve().is_relative_to(ROOT):
        parser.error('Keep the raw imagery and point tiles outside the repository')
    dest = ROOT / 'live/public/assets/terrain'
    for site in args.site or REFERENCES:
        data, summary = bake(args.raw_dir / site, *REFERENCES[site])
        if len(data) > 240_000:
            raise ValueError(f'{site} terrain imagery exceeds 240 KB')
        (dest / f'{site}-surface.bin').write_bytes(data)
        print(f'{site}: {len(data):,} bytes {summary}', flush=True)


if __name__ == '__main__':
    main()
