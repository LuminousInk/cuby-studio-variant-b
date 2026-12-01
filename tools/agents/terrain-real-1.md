TASK=terrain-real-1. Read tools/agents/COMMON.md, tools/agents/borg-rules.md and docs/borg/TRIAGE.md (BlenderGIS entry: GPL, IDEAS ONLY, clean-room) first.
Goal: real coastal hills and ridges behind and beside the Pacific Palisades homes instead of procedural lumps, so the horizon and the view out of every window look like Southern California.

## Hard rules
- NEVER use the real client parcel or its address. The LA Rebuild project is a real client project: use ONE generic reference location in the Pacific Palisades hills (centre about 34.0459 N, -118.5264 W,
  a coastal ridge above the Pacific Coast Highway) for ALL Palisades-style homes. Do not send any project data, home names or client information to any service; plain public data downloads only.
- Do not copy BlenderGIS code (GPL). Write your own downloader and mesher from public API documentation.

## Do
1. DATA. Fetch public-domain USGS 3DEP elevation for a 6 km x 6 km window around the reference point through the public National Map ImageServer
   (https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer, exportImage as 32-bit float TIFF or PNG, 10 m or 30 m resolution; check it is reachable from this sandbox, the
   AWS terrain tiles at https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png are a fallback) and, only if reachable, a coarse bathymetry or simply a flat sea at 0 m.
   Store raw downloads OUTSIDE the repo (/home/user/dem-raw/), commit only the processed heightfield.
2. PROCESS. tools/terrain/build-dem.mjs (or .py): clean, resample (about 512x512 over the window, float16 or 16-bit PNG, at most 0.7 MB), smooth the noise, compute a coast mask and slope, write
   live/public/assets/terrain/palisades-dem.png (or .bin) plus a manifest with origin, extent, vertical scale and the data credit ("USGS 3DEP, public domain"). Add the credit to THIRD_PARTY_NOTICES.md.
3. ENGINE. Use the heightfield ONLY for the far field: the "coastal slopes and ridges" mesh and the "hillside neighbourhood" backdrop (live/src/landscape/terrain.ts, coastal.ts, siteContext.ts), blended into
   the existing tuned near terrain with a smooth transition ring; never change the lot, the building pads, lawns, paths, planting clearance or drainage near the homes (their tests and golden files must stay
   green). The heightfield is rotated and offset per home so each Palisades-style home sees a different, believable ridge line; sea level and shoreline match the existing ocean. LODs: a 129x129 near-far grid
   and a 65x65 for the low tier; vertex shader displacement is NOT allowed (keep it CPU built once per home load, as now). Atmospheric haze layers (the sky task adds them) must still work.
4. LOOK. Distant ridges get rock/dry-brush colour variation, drainage lines, and darker chaparral patches by slope and aspect (south-facing dry, north-facing greener); they fade into haze. Check from the
   hero, terrace, aerial and from inside windows (great room and primary views), golden hour and midday.
5. PERFORMANCE. perf-layers and perf-stages (tools/qa) before and after on the integrated tier: the far field may add at most 3 percent to scene time; phone draw calls and memory within +5 percent.
   The extra asset weighs at most 1 MB in total.

## Constraints
- Artifact only: no network at runtime (all data baked into assets), no WASM, no deploys, no pushes. Public build must not contain LA Rebuild data.
- Do not touch the UI chrome, furniture/staging/catalog, groundMaterial/post/quality, or the engine sky (sky-landscape-3 owns it; coordinate by keeping your edits inside landscape/*).

## Acceptance
- /tmp/cuby-shots/terrain-real-1/: before/after hero, terrace, aerial and window views for each Palisades-style home (phone and desktop), the heightfield preview, perf table, the credit line.
  Look at every image; if the result looks worse than the procedural far field for any home, keep the old one for that home and say so. tsc, vitest, build green.
