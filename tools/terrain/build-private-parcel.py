#!/usr/bin/env python3
"""Generate the private parcel asset from an external address file.

Uses NumPy, SciPy and Pillow. The imagery bake also needs laspy, lazrs and
pyproj. Network requests take place only here. The artifact loads one local binary.
"""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import re
import runpy
import struct
import sys
from urllib.parse import urlencode
from urllib.request import Request, urlopen
import zlib

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
GENERIC = runpy.run_path(str(ROOT / 'tools/terrain/build-dem.py'))
USGS = GENERIC['SERVICE']
COUNTY = 'https://rpgis.isd.lacounty.gov/arcgis/rest/services/GISNET_Public/MapServer'
PARCEL = 'https://cache.gis.lacounty.gov/cache/rest/services/LACounty_Cache/LACounty_Parcel/MapServer/0'
ROADS = 'https://services.arcgis.com/RmCCgQtiZLDCtblq/arcgis/rest/services/eGIS_Addressing_ROAD_LINES/FeatureServer/0'
CENSUS = 'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress'
OUT = ROOT / 'live/private-assets/parcel/site.bin'
FAR_EXTENT = 6000
FAR_SIDE = 512
NEAR_EXTENT = 1000
# Building-local envelope including porch, roof overhangs and pad clearance.
# The house model and its UVs stay in these same authored axes.
PAD = [(-0.72, -6.76), (16.34, -6.76), (16.34, 4.75), (-0.72, 4.75)]


def request(url, params, folder, name, image=False):
    cache = folder / name
    for attempt in range(2):
        try:
            current = cache.exists()
            if current:
                data = cache.read_bytes()
            else:
                headers = {'User-Agent': 'LocalTerrainPreview/1.0 (single-site lookup)'}
                with urlopen(Request(url + '?' + urlencode(params), headers=headers), timeout=65) as response:
                    data = response.read()
            if image:
                if data[:4] not in (b'II*\0', b'MM\0*'):
                    raise ValueError('Expected floating-point TIFF')
                obj = cache
            else:
                obj = json.loads(data)
                if isinstance(obj, dict) and 'error' in obj:
                    raise ValueError('The service returned an error')
            if not current:
                cache.write_bytes(data)
            return obj
        except (OSError, ValueError):
            if cache.exists():
                cache.unlink()
            if attempt:
                raise ValueError(f'{name} lookup failed') from None


def words(s):
    return ' '.join(re.findall('[A-Z0-9]+', (s or '').upper()))


def street_key(s):
    return ' '.join({'AVENUE': 'AVE', 'BOULEVARD': 'BLVD', 'DRIVE': 'DR',
                     'LANE': 'LN', 'ROAD': 'RD', 'STREET': 'ST'}.get(t, t)
                    for t in words(s).split())


def query(layer, folder, name, fields, **params):
    payload = request(layer + '/query', dict(f='geojson', outSR=4326,
                      returnGeometry='true', outFields=fields, **params), folder, name)
    if payload.get('exceededTransferLimit'):
        raise ValueError(f'{name} exceeded the query limit')
    return payload.get('features', [])


def address_parcel(address, folder):
    try:
        result = request(CENSUS, dict(address=address, benchmark='Public_AR_Current',
                                      format='json'), folder, 'census.json')
    except ValueError:
        result = {}
    matches = result.get('result', {}).get('addressMatches', [])
    first = address.split(',')[0]
    key = street_key(first)
    # Use the geocoder's normalized street if presented with an unpunctuated address.
    if matches:
        match = matches[0]
        parts = match['addressComponents']
        number = re.match(r'\d+', key)
        normalized_match = words(match['matchedAddress'])
        if not number or not normalized_match.startswith(number[0] + ' ') or words(parts['streetName']) not in key:
            raise ValueError('The Census street match disagrees with the input')
        key = street_key(' '.join([number[0], *(parts.get(k) or '' for k in
                         ('preDirection', 'preType', 'streetName', 'suffixType', 'suffixDirection'))]))
    else:
        osm = request('https://nominatim.openstreetmap.org/search',
                      dict(q=address, format='jsonv2', addressdetails=1, limit=3), folder, 'osm.json')
        points = [entry for entry in osm if entry.get('address', {}).get('house_number')]
        if len(points) != 1:
            raise ValueError('The geocoders could not resolve a unique street address')
        parts = points[0]['address']
        key = street_key(f"{parts['house_number']} {parts['road']}")
        match = {'coordinates': {'x': float(points[0]['lon']), 'y': float(points[0]['lat'])}}
    zip_code = re.search(r'\b\d{5}(?:-\d{4})?\s*$', address)
    # Query exact situs by an address prefix. A ranged Census point can miss the
    # actual parcel by multiple blocks, so a nearest-polygon lookup is unsafe.
    prefix = key.rsplit(' ', 1)[0].replace("'", "''")
    where = f"(UPPER(SitusFullAddress) LIKE '{prefix}%' OR UPPER(SitusAddress) LIKE '{prefix}%')"
    parcels = query(PARCEL, folder, 'county-parcel.json', 'SitusFullAddress,SitusAddress', where=where)
    selected = [f for f in parcels if any(street_key(v).startswith(key + ' ') or street_key(v) == key
                for v in f['properties'].values() if v)
                and (not zip_code or any(zip_code[0][:5] in v for v in f['properties'].values() if v))]
    if len(selected) != 1 or selected[0]['geometry']['type'] != 'Polygon':
        raise ValueError('A unique county parcel with the matching situs was not found')
    return selected[0]['geometry']['coordinates'][0][:-1], match['coordinates']


def bounds(origin, scale, radius):
    lon, lat = origin
    dx, dz = radius / np.abs(scale)
    return (lon - dx, lat - dz, lon + dx, lat + dz)


def local_query(layer, folder, name, fields, origin, scale, radius):
    return query(layer, folder, name, fields, where='1=1', inSR=4326,
                 geometryType='esriGeometryEnvelope', geometry=','.join(map(str, bounds(origin, scale, radius))))


def raster(folder, origin, scale, extent, step):
    side = extent // step
    bbox = bounds(origin, scale, extent / 2)
    params = GENERIC['elevation_export'](bbox, side)
    path = request(USGS + '/exportImage', params, folder, f'dem-{extent}-{step}.tif', image=True)
    with Image.open(path) as image:
        if image.size != (side, side) or image.mode != 'F':
            raise ValueError('Unexpected DEM raster size or pixel format')
        west, north = image.tag_v2[33922][3:5]
        dx, dy = image.tag_v2[33550][:2]
        if not np.allclose((west, north - side * dy, west + side * dx, north), bbox, atol=1e-7, rtol=0):
            raise ValueError('DEM georeferencing does not match the request')
        return np.array(image)


def sample(grid, extent, east_south):
    size = grid.shape[0]
    coords = (np.asarray(east_south)[..., ::-1] / extent + 0.5) * size - 0.5
    return ndimage.map_coordinates(grid, np.atleast_2d(coords).T, order=1, mode='nearest')


def resize(grid, side):
    p = (np.arange(side) + 0.5) * grid.shape[0] / side - 0.5
    return ndimage.map_coordinates(grid, np.meshgrid(p, p, indexing='ij'), order=1, mode='nearest')


def elevation(folder, origin, scale):
    # Catalog LowPS follows native spacing, as opposed to requested output spacing.
    result = request(USGS + '/identify', dict(f='json', geometryType='esriGeometryPoint',
        geometry=json.dumps(dict(x=origin[0], y=origin[1], spatialReference={'wkid': 4326})),
        returnCatalogItems='true', returnGeometry='false'), folder, 'elevation-catalog.json')
    lidar = any(0 < f['attributes'].get('LowPS', 0) <= 1.25
                and f['attributes'].get('Category') == 1
                for f in result.get('catalogItems', {}).get('features', []))
    for step in ((1, 10, 30) if lidar else (10, 30)):
        try:
            near = raster(folder, origin, scale, NEAR_EXTENT, step)
            if not np.all(np.isfinite(near) & (near > 0) & (near < 655)):
                raise ValueError('Near DEM has missing or out-of-range cells')
            break
        except ValueError:
            near = None
    if near is None:
        raise ValueError('Unable to obtain a complete near-field DEM')
    coarse = raster(folder, origin, scale, FAR_EXTENT, 30)
    missing = ~np.isfinite(coarse) | (np.abs(coarse) > 2000)
    if missing.mean() > 0.1:
        raise ValueError('Too much of the far DEM is missing')
    if missing.any():
        nearest_cells = ndimage.distance_transform_edt(missing, return_distances=False, return_indices=True)
        coarse = coarse[tuple(nearest_cells)]
    try:
        far = raster(folder, origin, scale, FAR_EXTENT, 10)
        reference = resize(coarse, far.shape[0])
        # Missing offshore cells and large seams in the high-resolution mosaic.
        far = np.where(np.isfinite(far) & (np.abs(np.where(np.isfinite(far), far, -2000) - reference) < 32)
                       & (reference > 0.9), far, reference)
        far_step = 10
    except ValueError:
        far, far_step = coarse, 30
    far = resize(ndimage.gaussian_filter(far, 0.65), FAR_SIDE)
    edge = np.ones(far.shape, dtype=bool)
    edge[1:-1, 1:-1] = False
    low = far < 0.65
    ocean = ndimage.binary_propagation(edge & low, mask=low)
    far = np.where(ocean, 0, np.maximum(0, far))
    return near, far, ocean, step, far_step


def lines(feature, kind):
    geometry = feature['geometry']
    return [geometry['coordinates']] if geometry['type'] == kind else geometry['coordinates']


def nearest(point, a, b):
    delta = b - a
    return a + np.clip(np.dot(point - a, delta) / np.dot(delta, delta), 0, 1) * delta


def segments(line):
    return [(a, b) for a, b in zip(line[:-1], line[1:]) if np.linalg.norm(b-a) > 0.02]


def inside(point, polygon):
    x, z = point
    return sum((a[1] > z) != (b[1] > z) and x < a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1])
               for a, b in zip(polygon, np.roll(polygon, -1, axis=0))) % 2 == 1


def place(parcel, roads, geo, near, sea):
    # A situs name may follow the mailing street even where a different road
    # physically fronts the recorded polygon. Prefer the adjacent centreline.
    candidates = [(np.linalg.norm(nearest(np.zeros(2), a, b)), a, b, feature)
                  for feature in roads if feature['geometry']
                  for line in lines(feature, 'LineString')
                  for a, b in segments(geo(line)) if np.linalg.norm(b-a) >= 3]
    if not candidates:
        raise ValueError('County data does not contain a frontage street')
    distance, a, b, frontage = min(candidates, key=lambda item: item[0])
    if distance > 36:
        raise ValueError('No road centreline was found adjacent to the county parcel')
    frontage_name = street_key(frontage['properties']['FullName'])
    named = [geo(line) for feature in roads if street_key(feature['properties']['FullName']) == frontage_name
             for line in lines(feature, 'LineString')]
    side = (b - a) / np.linalg.norm(b - a)
    front = np.array([-side[1], side[0]])
    if np.dot(front, nearest(np.zeros(2), a, b)) < 0:
        side, front = -side, -front
    frame = np.stack([side, front], axis=1)
    boundary = parcel @ frame
    pad = np.array(PAD)
    # Try offsets along and across the frontage. The garage axis must reach the
    # roadway, every pad edge must fit, and the road/pad grade should be buildable.
    street_segments = [(u @ frame, v @ frame) for line in named for u, v in segments(line)]
    placements = []
    for dx in np.arange(-3, 3.01, 0.25):
        for dz in np.arange(-4, 4.01, 0.25):
            shift = np.array([dx - pad[:, 0].mean(), dz - pad[:, 1].mean()])
            checks = np.concatenate([np.linspace(u, v, 11) for u, v in zip(pad, np.roll(pad,-1,axis=0))])
            if not all(inside(p + shift, boundary) for p in checks):
                continue
            x = shift[0] + 1.68
            crossings = [u[1] + (x-u[0]) * (v[1]-u[1]) / (v[0]-u[0])
                         for u,v in street_segments if min(u[0], v[0]) <= x <= max(u[0], v[0]) and u[0] != v[0]]
            street_z = min((z for z in crossings if z > shift[1]+5), default=math.inf)
            if not math.isfinite(street_z):
                continue
            road_surface = sample(near, NEAR_EXTENT, [x, street_z] @ frame.T)[0]
            samples = sample(near, NEAR_EXTENT, np.vstack((pad, pad.mean(axis=0))) @ frame.T + shift @ frame.T)
            drive_length = street_z - shift[1] - 4.9
            if drive_length <= 3.5:
                continue
            level = np.clip(np.median(samples), road_surface - 0.10*drive_length, road_surface + 0.12*drive_length)
            score = np.mean(np.abs(samples-level)) + 0.17 * abs(dx) + 0.07 * abs(dz)
            placements.append((score, shift, street_z, level))
    if not placements:
        raise ValueError('The authored building pad could not be fitted to the frontage')
    _, shift, street_z, level = min(placements, key=lambda item: item[0])
    # Water on the window edge is excluded from this nearest point calculation
    # so the result points to the coast rather than an arbitrary raster corner.
    zi, xi = np.where(sea)
    p = (np.stack([xi, zi], axis=1) + 0.5) * FAR_EXTENT / FAR_SIDE - FAR_EXTENT / 2
    p = p[np.max(np.abs(p), axis=1) < 2930]
    scene_origin = shift @ frame.T
    ocean = (p[np.argmin(np.linalg.norm(p-scene_origin, axis=1))] - scene_origin) @ frame
    return frame, shift, level, boundary-shift, street_z-shift[1], ocean


def round_points(points):
    return np.asarray(points).round(3).tolist()


def build(address, raw_dir, preview, with_imagery):
    # Keep source responses (including the geocoder address echo) outside the
    # worktree and isolate caches by address and then by verified parcel center.
    folder = raw_dir / hashlib.sha256(address.encode()).hexdigest()[:24]
    folder.mkdir(parents=True, exist_ok=True, mode=0o700)
    source, census_point = address_parcel(address, folder)
    origin = np.mean(source, axis=0)
    scale = np.array([111195 * math.cos(math.radians(origin[1])), -111195])
    geo = lambda points: (np.asarray(points)[..., :2] - origin) * scale
    raw = folder / hashlib.sha256(origin.tobytes()).hexdigest()[:16]
    raw.mkdir(exist_ok=True)
    near, far, sea, step, far_step = elevation(raw, origin, scale)
    parcel = geo(source)
    roads = local_query(ROADS, raw, 'roads.json', 'FullName,Type', origin, scale, 265)
    frame, shift, level, boundary, street_z, ocean = place(parcel, roads, geo, near, sea)
    local = lambda points: geo(points) @ frame - shift
    roads_local = [dict(points=round_points(local(line)), width=5.8 if 'ALY' not in (f['properties']['FullName'] or '') else 3.5)
                   for f in roads if f['properties']['FullName']
                   for line in lines(f, 'LineString') if len(line) > 1
                   and any(np.linalg.norm(p) < 135 for p in geo(line))]
    features = local_query(COUNTY + '/434', raw, 'footprints.json', 'HEIGHT', origin, scale, 135)
    buildings = []
    for feature in features:
        geom = feature['geometry']
        rings = [geom['coordinates']] if geom['type'] == 'Polygon' else geom['coordinates']
        for ring in rings:
            points = local(ring[0][:-1])
            centre = points.mean(axis=0)
            if len(points) < 3 or np.linalg.norm(centre - np.array([7.8, 0])) > 130:
                continue
            if any(inside(point, boundary) for point in [centre, *points]):
                continue
            # County building heights are feet. Elevation comes from USGS bare earth.
            height = np.clip(0.3048 * (feature['properties'].get('HEIGHT') or 16), 2.6, 12)
            buildings.append(dict(points=round_points(points), height=round(float(height), 2)))
    bearings = np.linspace(-np.pi, np.pi, 144, endpoint=False)
    directions = np.stack((np.sin(bearings), np.cos(bearings)), axis=1)
    # Average several cells per bearing to avoid pointing at a single DEM spike.
    def profile(grid, extent, distances):
        east_south = (directions[:, None, :] * np.array(distances)[None, :, None] + shift) @ frame.T
        return sample(grid, extent, east_south.reshape(-1, 2)).reshape((len(bearings), len(distances)))
    canyon = directions[np.argmin(profile(near, NEAR_EXTENT, [100, 150, 200, 260]).mean(axis=1))]
    ridge_ranges = np.array([550, 750, 950, 1200, 1500])
    horizon = (profile(far, FAR_EXTENT, ridge_ranges) - level) / ridge_ranges
    ridge = directions[np.argmax(horizon.max(axis=1))]
    yaw = math.atan2(frame[0,1], frame[1,1])
    manifest = dict(location=dict(latitude=origin[1], longitude=origin[0], timeZone='America/Los_Angeles',
                                 yaw=yaw, altitude=float(level)),
        geocode=census_point, streetBearing=(math.degrees(math.atan2(frame[0,0], -frame[1,0])) + 360) % 180,
        origin=round_points(shift @ frame.T), pad=PAD, boundary=round_points(boundary),
        sea=-float(level), ocean=round_points(ocean), canyon=round_points(canyon), ridge=round_points(ridge),
        roadZ=round(street_z, 3),
        roads=roads_local, buildings=buildings,
        nearSide=near.shape[0], nearExtent=NEAR_EXTENT, farResolution=far_step, nearResolution=step,
        credits=['USGS 3DEP · public domain', 'Los Angeles County Assessor · parcel geometry',
                 'Los Angeles County CAMS · street centerlines', 'LARIAC / Los Angeles County · 2023 building outlines'])
    far_bytes = GENERIC['pack_dem'](far, sea)
    imagery = b''
    if with_imagery:
        surface = runpy.run_path(str(ROOT / 'tools/terrain/build-terrain-imagery.py'))
        try:
            imagery, _ = surface['bake'](raw / 'surface', *origin, 'CA_LosAngeles_1_B23')
        except (ImportError, OSError, ValueError, KeyError):
            raise ValueError('Private surface bake failed. Use the existing private cache or --without-imagery.') from None
        manifest['farBytes'] = len(far_bytes)
        manifest['credits'].append('USDA NAIP and USGS 3DEP · public domain')
    data = json.dumps(manifest, separators=(',', ':')).encode()
    # Horizontal deltas with low/high byte planes retain centimetre precision.
    heights = np.rint(near * 100).astype('<u2')
    delta = np.diff(heights, axis=1, prepend=np.zeros((near.shape[0], 1), dtype='<u2'))
    near_bytes = zlib.compress(delta.astype('u1').tobytes() + (delta >> 8).astype('u1').tobytes(), 6)
    OUT.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    tmp = OUT.with_suffix('.tmp')
    tmp.write_bytes(struct.pack('<4sII', b'LAP1', len(data), len(near_bytes)) + data + near_bytes + far_bytes + imagery)
    tmp.replace(OUT)
    if preview:
        shade = np.uint8(35 + 155*(near-near.min())/np.ptp(near))
        image = Image.fromarray(shade).convert('RGB')
        draw = ImageDraw.Draw(image)
        px = lambda coords: [tuple(v) for v in ((np.array(coords)+shift) @ frame.T / NEAR_EXTENT + 0.5) * near.shape[0]]
        for road in roads_local:
            draw.line(px(road['points']), fill='#a5a7a8', width=3)
        draw.polygon(px(boundary), outline='#fcda64', width=2)
        draw.polygon(px(PAD), outline='#b7ddd2', width=2)
        c = near.shape[0] // 2
        image.crop((c-150, c-150, c+150, c+150)).save(preview)
    print(f'Private parcel ready: {step} m near DEM, {far_step} m far DEM, {len(buildings)} footprint masses, {OUT.stat().st_size:,} bytes')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--address-file', type=Path, required=True)
    parser.add_argument('--raw-dir', type=Path, required=True)
    parser.add_argument('--preview', type=Path)
    parser.add_argument('--without-imagery', action='store_true', help='Build the elevation and parcel layers only')
    args = parser.parse_args()
    for p in (args.address_file, args.raw_dir, args.preview):
        if p and p.resolve().is_relative_to(ROOT):
            parser.error('Address, source cache and previews must be outside the worktree')
    os.umask(0o077)
    try:
        address = ' '.join(args.address_file.read_text().split())
        if not address:
            raise ValueError('The address file is empty')
        build(address, args.raw_dir.resolve(), args.preview, not args.without_imagery)
    except (OSError, ValueError, KeyError, IndexError) as exc:
        # Errors may contain private source fields and URLs. Keep diagnostics local and redacted.
        sys.exit(str(exc) if isinstance(exc, ValueError) and not isinstance(exc, json.JSONDecodeError)
                 else 'A private parcel source could not be read')


if __name__ == '__main__':
    main()
