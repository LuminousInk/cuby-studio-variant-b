# Terrain imagery and lidar

Cuby Studio ships four offline terrain surface bakes totalling 567,277 bytes. Each bake contains a 256 × 256 palette map and vegetation-density and land-confidence planes across a 6 × 6 km reference window. The bake also contains generic tree and building measurements derived from lidar in the central 1.52 × 1.52 km. A scene loads its own bake from the artifact, and the two Sonoran listings share one file.

## Public reference locations

| Listing | Generic WGS84 reference (latitude, longitude) | NAIP catalog date and ground sample | USGS 3DEP point-cloud project | Bake size | Canopy / roof candidates |
| --- | --- | --- | --- | ---: | ---: |
| Canyon Modern | Pacific Palisades coastal ridge, `34.045900, -118.526400` | 2022-05-11, 0.6 m | `CA_LosAngeles_1_B23` | 139,311 B | 161 / 192 |
| Aspen | North edge of Crested Butte, Colorado, `38.878000, -106.984000` | 2019-09-14, 0.6 m | `CO_WestCentral_2019` | 172,668 B | 877 / 114 |
| Palisades 694 and 1118 | Sonoran foothills near North Scottsdale, Arizona, `33.760000, -111.858000` | 2023-06-15, 0.3 m | `AZ_MaricopaPinal_1_2020` | 101,569 B | 85 / 136 |
| Modern Farmhouse | Cornell area of the Santa Monica Mountains, `34.119000, -118.792000` | 2022-05-12, 0.6 m | `CA_LosAngeles_1_B23` | 153,729 B | 1,565 / 332 |

Sources were retrieved on 2026-12-02 UTC. USGS's NAIP catalog reports the listed acquisition dates and nominal resolution. The export is a live mosaic, so keep the external cache for byte-for-byte regeneration. All four outputs used the NAIP ImageServer and the USGS 2021 NLCD 30 m land-cover WMS. The National Map Imagery Only MapServer also responded and is the aerial fallback. The Colorado 3DEP tile downloads for central Aspen returned HTTP 429. The Crested Butte reference uses accessible lidar in the same mountain range. The three lidar project vintages are Los Angeles B23, West Central Colorado 2019, and Maricopa–Pinal 2020. [NAIP ImageServer](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer) · [NAIP catalog](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/query) · [Imagery Only MapServer](https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer) · [NLCD 2021](https://data.usgs.gov/datacatalog/data/USGS%3A649595d8d34ef77fcb01dca1) · [3DEP/Entwine source](https://registry.opendata.aws/usgs-lidar/)

USDA NAIP is public domain with attribution. The USGS 3DEP and NLCD products are public domain. NAIP and NLCD supply the shoreline and cover evidence. The existing 3DEP bare-earth terrain and ocean geometry set the rendered shoreline. [USDA NAIP license](https://registry.opendata.aws/naip/) · [USGS 3DEP public domain](https://catalog.data.gov/dataset/lidar-point-cloud-usgs-national-map-3dep-downloadable-data-collection) · [Third-party notices](../THIRD_PARTY_NOTICES.md)

## Bake and render

The bake exports 768 × 768 RGB, estimates vegetation, rock and developed cover from local colours and NLCD classes, and remaps those weights to an authored palette. A 23 m Gaussian and area averaging remove individual roofs, cars and people before encoding. The shoreline-confidence plane attenuates aerial colour near open water. No imagery pixels, LAZ files or high-resolution rasters ship in the artifact.

The 3DEP sampler reads only intersecting Entwine nodes to approximately 3.2 projected metres or finer. It grids class-2 ground and the upper returns at 2 m, subtracts terrain from the upper surface, and estimates a height and radius around each supported canopy peak. It uses class-6 roof returns where supplied. For ground/unclassified surveys it infers elevated roof patches from height continuity and developed land cover. These are approximate dimensions for generic massing. Terrain/roof steepness, building limits, road clearance and camera clearance reduce the runtime selection. Existing authored context supplies a fallback where there are no reliable matches.

The Palisades bake follows the same rotation and translation as its existing DEM. Aspen, the desert listings and the farmhouse sample their regional palettes and object sizes on the authored site layouts. The listing locations, near grades and authored coastal backdrops are preserved. The mid-field tint fades in from 43 to 95 m, shares the existing curvature varying, and is written into the desktop ground cache during the existing bake. Far colour is stored in the terrain's existing vertex colours. Phone terrain adds zero texture samples. Trees, chaparral and roof masses reuse their existing batches and materials.

## Regenerate

Use Python with NumPy, SciPy, Pillow, laspy, lazrs and pyproj. These are offline authoring dependencies. Keep raw downloads in an external directory.

```sh
OPENBLAS_NUM_THREADS=1 python tools/terrain/build-terrain-imagery.py \
  --raw-dir /tmp/cuby-public-terrain-cache
```

Repeat `--site` for a subset of `palisades`, `aspen`, `sonoran` and `ranch`. The output assets are `live/public/assets/terrain/*-surface.bin`. The `GND1` header records the side length, extent and object counts. The zlib payload contains five byte planes, then fixed-width local-metre canopy and mass records. The generator prints the source and candidate counts. Preserve the raw cache to reproduce the same service snapshots.

For the private build, run the existing parcel generator with the external address file and a restricted external source cache. The generator adds a surface bake to the existing ignored `live/private-assets/parcel/site.bin`. The surveyed terrain frame registers the tint and canopy. The county footprints retain their positions and use lidar heights where a compatible return lies inside the footprint. `--without-imagery` generates the elevation-only parcel. Previously built parcel binaries continue to open. The public build guard checks the appended surface signature as well as existing parcel signatures and text.

```sh
OPENBLAS_NUM_THREADS=1 python tools/terrain/build-private-parcel.py \
  --address-file "$CUBY_PARCEL_ADDRESS_FILE" --raw-dir "$CUBY_PARCEL_RAW_DIR"
(cd live && CUBY_PUBLIC=1 ./node_modules/.bin/vite build --outDir /tmp/cuby-terrain-public)
node tools/terrain/check-public-parcel.mjs /tmp/cuby-terrain-public "$CUBY_PARCEL_ADDRESS_FILE"
```

## Verification

TypeScript, both Vite builds and Vitest passed. The private suite recorded 423 passes and 3 skips. The public imagery tests passed all five cases. The regenerated parcel was present when the public build was made. Its coordinates, address, asset path and all three binary signatures passed the public-build isolation check. The verified public package contains 379 files and zero WASM files. No geometry goldens were regenerated. [Vitest](/tmp/cuby-shots/terrain-imagery-1/vitest-verified.log) · [Public isolation](/tmp/cuby-shots/terrain-imagery-1/public-isolation.log)

Gemini reviewed four public phone renders covering the Canyon Modern and Aspen settings in both light presets. It scored them 2.5/10. Ground colour still reads as broad, smooth bands in the wide views. Trees and foundations have weak ground contact. The low-tier neighbouring masses and road edges remain visibly simplified, and Aspen's authored coastal horizon is conspicuous. Private renders were reviewed locally. [Public art-direction review](/tmp/cuby-shots/terrain-imagery-1/gemini-retry.log)

The integrated desktop profile ran on Chromium SwiftShader at a 558 × 402 drawing buffer. The harness selects the Intel Iris Xe code path. The host has no physical GPU, so these are synchronized software readback times. Two before/after runs gave settled times of 451.2 → 431.2 ms and 956.3 → 506.6 ms, and moving times of 374.3 → 343.3 ms and 600.3 → 342.5 ms. Shadow refresh changed from 626.1 → 671.9 ms and 918.3 → 648.7 ms. The spread limits what can be concluded about hardware frame time. The settled hero submitted 245 → 247 draws and about 560k triangles in both builds. The moving frame submitted 241 → 243 draws. Shadow refresh submitted 684 draws in both builds. [Integrated software-profile report](/tmp/cuby-shots/terrain-imagery-1/perf-integrated.jsonl)

| Low phone at 390 × 844 | Hero draws | Hero triangles | Room draws | Hero programs | Hero textures |
| --- | ---: | ---: | ---: | ---: | ---: |
| Canyon Modern | 176 → 176 | 408,551 → 408,551 | 64 → 64 | 78 → 78 | 324 → 321 |
| Aspen | 209 → 207 | 530,904 → 528,780 | 123 → 121 | 81 → 81 | 340 → 340 |

The official phone probe exercised two reference homes. These metrics meet the repo's targets of 250 hero draws, 600k hero triangles and 150 room draws. The reported uncollected heap grew from 110.6 to 117.3 MiB on Canyon Modern and 159.3 to 179.3 MiB on Aspen. Those values mix live allocations with uncollected work. [Phone probe](/tmp/cuby-shots/terrain-imagery-1/phone-budget.log)

The public landing and home-switch browser journey passed all 12 steps, with zero missing assets and browser errors. [Public journey](/tmp/cuby-shots/terrain-imagery-1/journey-public-final/journey.json)

The public Canyon Modern and private LA Rebuild viewer journeys each passed all 18 steps, including exterior, walk, plan, finishes, time presets and guided tour. The private run stayed local. [Canyon Modern viewer journey](/tmp/cuby-shots/terrain-imagery-1/journey-viewer-verified/journey.json)

The Low contact sheets contain 24 nonblank before-and-after pairs from the same build base across all six homes, midday and golden hour, at the exterior hero or front station and at aerial. The midday-to-golden transition added no programs on any Low sample. The farmhouse and private street-level captures show a door-finish difference between runs, so those surfaces are poor comparison points. Desktop captures use the selected quality algorithms on software WebGL at reduced drawing-buffer and shadow-map resolutions. The desktop overlook puts the mid-field and ridges in frame. [Public contact sheets](/tmp/cuby-shots/terrain-imagery-1/sheets) · [Public Aspen Medium art-direction review](/tmp/cuby-shots/terrain-imagery-1/gemini-overlook.log)

Gemini scored the two public Aspen Medium overlooks 1.5/10. Flat-looking slopes and low-contrast clouded ridges still resemble a coarse heightfield. Isolated roof proxies and vegetation lack convincing contact shadows. The geographic data adds real variation in cover and object dimensions, while texture detail, shadowing and the authored coastal landforms still limit realism.

The complete Low and Medium comparisons cover six homes at both times of day. High pairs were captured for Canyon Modern and Aspen. High pairs for the farmhouse, both desert listings and the private lot remain outstanding after the browser process time limit. Matching private sheets are under `/tmp/cuby-shots/terrain-imagery-1/private/sheets` and stay local. [Verified public Medium example](/tmp/cuby-shots/terrain-imagery-1/sheets/woodland-modern-desktop-medium-profile.jpg)
