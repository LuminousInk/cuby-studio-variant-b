# Terrain rendering

The terrain uses the existing world-space ground cache on desktop low and medium. A generated 256 × 256 texture supplies macro colour variation, cover, drainage and relief. The live shader uses rotated planar samples for turf, soil, dry cover and sandstone. Near-field detail normals still fade into the cached ground. Mid-field scans fade to a simpler palette, and the terrain uses vertex colour from the bundled USGS 3DEP elevation raster on the distant ridges. The existing USGS 3DEP data is public domain. The app adds no packaged asset files.

The bluff and shoulder share the procedural drainage pattern with the material and scrub placement. Soil collects in concave channels, exposed faces favour rock, and vegetation gathers on gentler slopes and around draws. One batch of 80-triangle sandstone instances replaces the distant outcrop and boulder model batches on medium and high. The low tier uses the terrain surface for rock relief.

The managed turf feathers inside the lot boundary. Gravel verges blend into surrounding soil. The neighbourhood road uses its existing strip mesh with a weathered margin. The surf shader adds irregular swash and samples its foam texture only near the beach. Distant elevation has slightly more relief and the haze builds more strongly on the farthest ridges. The terrain uses the existing local coast orientation and keeps the house grades and shoreline datum.

## Baseline review

| Home | Visible terrain cues |
| --- | --- |
| Canyon Modern | Soft mid-field texture, evenly scattered scrub, sharp porch path margins and a continuous sculpted coastal ridge in aerials. |
| Aspen | Smooth walk-out banks, uniform lower lawn, a flat street shelf at entry and a nearly continuous pale ridge behind the house. |
| Modern Farmhouse | Broad, regular lawn and driveway, a flat skyline from the street and contour-like shoreline foam from above. |
| Palisades 694 | High-contrast gravel path against turf, sparse slope relief and repeating mottling on the hills. |
| Palisades 1118 | Even turf around the planting beds, a hard path boundary and similar tones across the near and far hills. |
| Private listing | A sharp parcel cutoff, crisp gravel and bed edges, and a pale backdrop from the deck. Review frames stay local. |

## Browser performance

The benchmark uses `tools/qa/perf-stages.cjs` at 800 × 500, DPR 1, with the integrated profile selecting medium quality. Times include synchronous pixel readback on Chromium SwiftShader. This host has no hardware GPU. It can compare submitted work and sample software timings. Actual integrated GPU frame time remains unmeasured.

| Canyon Modern hero | Before | After |
| --- | ---: | ---: |
| Settled readback | 3,335.7 ms | 1,590.6 ms |
| Settled CPU submission | 54.0 ms | 33.2 ms |
| Settled draws | 215 | 214 |
| Settled triangles | 554,073 | 541,850 |
| Moving readback | 2,746.3 ms | 1,443.1 ms |
| Moving draws | 215 | 214 |
| Moving triangles | 554,077 | 541,846 |
| Shadow refresh draws | 616 | 609 |
| Shadow refresh triangles | 1,468,267 | 1,431,192 |

The new geology draw is instanced. New shaders reuse the existing terrain and road meshes. [First pair](/tmp/cuby-shots/terrain-pro-1/perf-final.jsonl)

A second pair reversed the run order. Settled readback was 1,422.9 → 1,011.3 ms (−28.9%). Moving readback was 1,441.8 → 975.0 ms (−32.4%). Counts matched the first pair. A separate baseline sample recorded 1,498.7 ms settled and 1,653.9 ms moving. The software timing varies with host load. Both matched runs fall within the +3% target on the integrated software profile. [Second pair](/tmp/cuby-shots/terrain-pro-1/perf-repeat.jsonl)

The official phone probe ran at 390 × 844 CSS pixels and DPR 1. The before values are the desktop-perf-3 results on the same harness. The thresholds are 250 draws and 600,000 triangles for the hero, and 150 draws for the room.

| Medium phone | Hero draws | Hero triangles | Room draws |
| --- | ---: | ---: | ---: |
| Canyon Modern | 226 → 228 | 578,410 → 558,215 | 94 → 93 |
| Aspen | 268 → 269 | 822,442 → 816,260 | 155 → 160 |

The screenshot samples for all six low-tier exterior heroes fit the phone thresholds. Canyon Modern also fits at medium, alongside the other public exterior heroes except Aspen. Aspen remains over them. In Aspen’s room, the probe recorded four more procedural chaparral draws and one rock draw. The triangle count fell from 451,082 to 446,936. [Phone probe](/tmp/cuby-shots/terrain-pro-1/phone-budget.log)

## Visual and build verification

- The 36 contact sheets contain 324 before-and-after pairs across 27 authored exterior stations, low, medium and high quality, desktop and phone, and the listing’s midday and golden-hour presets. Validation found 648 nonblank images, matching dimensions and no browser errors or missing assets. The software capture drivers were Mesa llvmpipe and SwiftShader. Some farmhouse pairs show a different door finish after the capture resumed from a cold open. The private sheets stay local in the private subdirectory. [Public contact sheets](/tmp/cuby-shots/terrain-pro-1/sheets/index.md) · [Capture validation](/tmp/cuby-shots/terrain-pro-1/capture-validation.json) · [Frame counts](/tmp/cuby-shots/terrain-pro-1/frame-counts.csv)
- Gemini scored the final Canyon Modern aerial 2/10 and the final Aspen and Canyon Modern multi-view sample 3/10. Smooth or faceted hillsides, weak building contact, flat-looking lawns, regular paths, bare tree bases and a sharp shadow silhouette still read as CG. [Aerial critique](/tmp/cuby-shots/terrain-pro-1/gemini-coast-final.log) · [Multi-view critique](/tmp/cuby-shots/terrain-pro-1/gemini-final.log)
- TypeScript, private and public Vite builds and Vitest passed. Vitest recorded 397 passes and 3 skips. The Aspen terrain material position checksum is the sole regenerated golden. The public package contains 370 files, zero private payloads and zero WASM files. [Vitest](/tmp/cuby-shots/terrain-pro-1/vitest-final.log) · [Public isolation](/tmp/cuby-shots/terrain-pro-1/public-isolation.txt)
- The standalone public home-switch journey passed all 12 steps. The combined run also passed browser history and the complete Canyon Modern walkthrough, including photo and PDF export, editor import and configuration history. The long combined run crashed Chromium while entering Aspen Plan. A fresh Aspen viewer run passed all 18 steps, including that Plan view. [Public switch run](/tmp/cuby-shots/terrain-pro-1/journey-public-switches/journey.json) · [Combined journey](/tmp/cuby-shots/terrain-pro-1/journey-final/journey.json) · [Aspen viewer](/tmp/cuby-shots/terrain-pro-1/journey-aspen-viewer/journey.json)
