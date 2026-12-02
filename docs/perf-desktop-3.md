# Desktop performance 3

The public artifact keeps all five public homes, including Palisades 694 and Palisades 1118. The private build also keeps LA Rebuild. After splitting the specs, neither Palisades plan is on Canyon Modern’s critical path or in its active scene. The two chunks total about 25 KB uncompressed in the public build. Trimming them would mainly reduce the package size for a Canyon Modern session.

## Loading

The landing carousel, collection and gallery use card information. The bootstrap resolves the URL or saved home ID and imports only that home’s authored spec. It stages only that home’s default interior. Photo tours load their stations on opening. Legacy stations obtain the spec for their own home. The next home in the collection can warm its spec module during browser idle after the selected scene settles. The preload performs no staging or asset requests.

Lightmap manifests and atlases, furniture and vegetation models, room and window probes, and terrain depend on the active scene. A scene switch clears the previous terrain, probes, decoded model and texture caches, and staged interior packages. Pending terrain and model fetches can abort. The browser retains evaluated JS modules and can reuse cached packaged files. A single decoded generic Palisades elevation raster is shared by the qualifying coastal lots.

The cold-load probe opened Canyon Modern from the public landing page at 960 × 640 CSS pixels and DPR 1, using Chromium with SwiftShader. The sizes are uncompressed resource response bodies with the local server’s transfer settings. JS is the subset served as `.js`. Heap is the Chromium reading without forced collection. Textures and geometries are renderer resource counts. The first-paint sample uses first contentful paint (FCP). Explore ready is the DOM ready mark and settled is the end of the selected scene’s streaming. Wall times and CPU samples are single observations from a shared, CPU-limited runner.

| Tier | Milestone | Responses | All MiB | JS MiB | Elapsed s | Script ms | JS heap MiB | Textures | Geometries |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| low | FCP | 12 → 14 | 2.55 → 2.47 | 2.40 → 2.33 | 0.29 → 0.56 | 101 → 202 | 8.5 → 7.1 | 0 → 0 | 0 → 0 |
| low | Explore ready | 21 → 24 | 7.06 → 6.99 | 3.35 → 3.28 | 4.14 → 12.22 | 168 → 304 | 21.5 → 26.3 | 67 → 67 | 39 → 39 |
| low | Scene settled | 74 → 78 | 31.03 → 30.99 | 3.35 → 3.32 | 17.63 → 38.21 | 171 → 315 | 48.2 → 53.7 | 191 → 191 | 103 → 103 |
| medium | FCP | 10 → 14 | 2.49 → 2.47 | 2.40 → 2.33 | 0.32 → 0.46 | 113 → 131 | 8.5 → 7.1 | 0 → 0 | 0 → 0 |
| medium | Explore ready | 21 → 24 | 7.06 → 6.99 | 3.35 → 3.28 | 8.59 → 13.88 | 390 → 291 | 16.8 → 24.2 | 89 → 81 | 44 → 44 |
| medium | Scene settled | 86 → 90 | 33.26 → 33.23 | 3.35 → 3.32 | 45.90 → 57.95 | 616 → 460 | 59.6 → 64.8 | 285 → 284 | 153 → 153 |
| high | FCP | 10 → 14 | 2.49 → 2.47 | 2.40 → 2.33 | 0.42 → 0.33 | 137 → 66 | 8.3 → 7.1 | 0 → 0 | 0 → 0 |
| high | Explore ready | 21 → 24 | 7.06 → 6.99 | 3.35 → 3.28 | 14.95 → 9.09 | 266 → 198 | 16.6 → 29.9 | 89 → 89 | 44 → 44 |
| high | Scene settled | 89 → 92 | 45.62 → 45.55 | 3.35 → 3.28 | 81.48 → 56.96 | 285 → 421 | 57.2 → 97.5 | 132 → 133 | 192 → 192 |

The low-tier startup JS payload fell by 74,978 bytes (3.0%). The FCP heap reading fell from 8.5 to 7.1 MiB. Explore ready timings and the later uncollected heap readings vary substantially with shader compilation and concurrent CPU load. Use the separate startup trace for a paired wall-clock check. The low and medium measured builds warmed Aspen after Explore ready and while other streaming was finishing. The final build waits for that streaming to finish before scheduling the idle warmup.

A separate cold low-tier Chromium trace measured main-thread JS events. The parse, compile and execution groups can overlap. Read each independently. Execution includes module evaluation and JS callbacks through each milestone.

| Milestone | Elapsed ms | V8 parse ms | V8 compile ms | JS execution ms |
| --- | ---: | ---: | ---: | ---: |
| FCP | 609 → 540 | 21 → 23 | 60 → 51 | 233 → 111 |
| Explore ready | 7,155 → 4,719 | 91 → 61 | 217 → 160 | 335 → 169 |

The traced pair was faster through Explore. The untraced runs show how much this milestone varies on the shared runner. The traces are saved as `trace-before.json` and `trace-after.json`.

The idle probe saw only the Canyon Modern and Aspen spec chunks, in that order. The local network log is in the per-tier JSON files under `/tmp/cuby-shots/desktop-perf-3/`. Each entry records the packaged URL path, bytes, start time and completion time.

The baseline’s first paint requested the app’s shared JavaScript, CSS, fonts where ready, and one landing image. All public house definitions were compiled into the eager JS graph. The split build adds only the selected `woodland-*.js` and the shared `listingView-*.js` helper to that path. There are no lightmaps, model files, scene geometries, GPU textures, or terrain fetches at FCP. The initial Explore requests include the selected preview and `lightmaps/woodland-modern/manifest.json`, `terrain/palisades-dem.bin`, and the shared atmosphere lookup. During streaming, the selected home requests its two lightmap images and UV binding, plus the necessary shared furniture and planting models and textures. Room and sky probes are generated in WebGL. There is one DEM request and no per-home terrain tile set.

## Rendering

Desktop now draws the terrain after opaque buildings, plants and furniture. Depth testing can reject covered ground before the expensive terrain shader runs. Low and medium also reuse the existing conservative wall, floor and frustum culler for the live camera, which can skip draws and trim out-of-view index ranges. The desktop culler is scoped to live-camera frames outside shadow refreshes. Still capture and probe cameras use the complete caster set.

The desktop governor uses 12 moving frame intervals per window and preserves short-gesture evidence across brief idle gaps while excluding the gaps themselves. It responds to persistent slow movement with the existing staged reductions, including a 0.60 resolution floor. A cooldown and a longer recovery threshold separate reductions from increases. The existing still refinement and render-on-demand loop remain in use. Direct opening draws defer the following animation frame to a separate refresh. The `?perf=1` panel shows target, preset lock, sample source, current scale, idle or active state, MSAA and AO. A settled low-tier exterior submitted zero frames over 800 ms. Moving the hour forward queued a render and submitted two frames by the following two RAF callbacks.

Fixed-tier samples use the live camera and the whole rendering pipeline at 960 × 640 and DPR 1. Draws and triangles include all submitted passes. The timing column is a single CPU-side sample including `gl.finish()`. SwiftShader may queue work outside this measurement and concurrent CPU load varies, so use the submission counts and the readback check for comparisons. Hardware GPU duration and FPS require a separate device measurement.

| Tier | View | Draws | Triangles | Submit + `gl.finish()` ms |
| --- | --- | ---: | ---: | ---: |
| low | Explore exterior | 177 → 165 | 407,885 → 398,871 | 8.9 → 8.9 |
| low | Great Room | 78 → 75 | 164,416 → 153,519 | 2.3 → 5.5 |
| low | Plan transition | 115 → 115 | 278,464 → 278,464 | 7.9 → 21.1 |
| medium | Explore exterior | 258 → 245 | 580,778 → 578,602 | 14.5 → 25.3 |
| medium | Great Room | 140 → 131 | 242,363 → 231,629 | 13.0 → 13.1 |
| medium | Plan transition | 168 → 168 | 364,487 → 364,487 | 41.7 → 7.9 |
| high | Explore exterior | 462 → 462 | 1,094,035 → 1,094,035 | 34.3 → 26.2 |
| high | Great Room | 203 → 203 | 374,480 → 374,480 | 12.7 → 20.5 |
| high | Plan transition | 256 → 256 | 559,483 → 559,483 | 7.1 → 12.5 |

The screenshot run entered Plan with the normal animated transition. The table identifies that sample as a transition. The synchronized check measures the final overhead Plan pose at each tier.

### Synchronized check

A second run used 800 × 600 at DPR 1 and the `perf-stages` one-pixel readback method. Each entry is the median of three complete frames. The readback waits for software graphics work and includes CPU submission and synchronization. The Plan camera was placed immediately at its final pose. These results describe the sampled software runs. Browser load varied between the baseline and the updated build.

| Tier | View | Draws | Triangles | CPU submit ms | Submit + readback ms |
| --- | --- | ---: | ---: | ---: | ---: |
| low | Plan | 175 → 175 | 422,805 → 422,805 | 16.3 → 11.3 | 417.2 → 336.3 |
| medium | Explore exterior | 252 → 240 | 568,921 → 566,825 | 17.9 → 24.6 | 1,595.4 → 816.5 |
| medium | Great Room | 132 → 125 | 236,849 → 226,503 | 58.1 → 13.9 | 2,170.2 → 810.9 |
| medium | Plan | 249 → 249 | 564,032 → 564,032 | 20.9 → 20.4 | 940.1 → 629.3 |
| high | Plan | 465 → 465 | 1,066,813 → 1,066,813 | 21.9 → 8.9 | 1,543.2 → 1,520.5 |

Within the updated build, restoring the old ground draw order raised the exterior readback from 816.5 to 1,117.4 ms and the room from 810.9 to 1,160.7 ms, with the same triangles and draws. The new order reduced the proxy by 27% and 30% in those pairs. The agreed draw counts isolate the render-order change from the wall culler. The same-pose exterior using the moving post preset measured 2,213.3 → 898.8 ms across builds. The synchronized medium run had 291 geometries and 467 textures at the exterior, then 292 and 475 at the room and plan, on both builds.

The crop comparisons use the same tier and camera. The great-room crops were pixel-identical at all three tiers. In tier order, the central exterior crops had mean absolute RGB differences of 1.34, 2.57 and 1.86 per channel out of 255. Shadows, glazing, hardscape, and planting composition matched visually. Foliage and water move between runs. The Plan transition crops differed by 0.10, 0.09 and 0.14 per channel. The settled Plan pairs differed by at most 0.001 per channel across the full image. [Low comparison](/tmp/cuby-shots/desktop-perf-3/compare-low.jpg), [medium comparison](/tmp/cuby-shots/desktop-perf-3/compare-medium.jpg), [high comparison](/tmp/cuby-shots/desktop-perf-3/compare-high.jpg), [settled Plan comparisons](/tmp/cuby-shots/desktop-perf-3/compare-settled-plans.jpg).

## Verification

TypeScript, the public and private Vite builds, and the full Vitest run passed. Vitest reported 397 passes and 3 skips. The interior validator completed all 20 packages with zero errors and 55 warnings. The public output contains 370 files, up from 362 and within the artifact limit of 512. The public package has no LA Rebuild asset paths, listing names or spec chunks, and neither output has a WASM file. No goldens changed.

### Phone budgets

The complete public phone matrix used `tools/qa/phone-budget.cjs` in the sandboxed iframe at 390 × 844 and DPR 1. The exterior ceilings are 250 draws and 600,000 triangles. The room ceiling is 150 draws.

| Home | Tier | Exterior draws | Exterior triangles | Room draws | Room triangles |
| --- | --- | ---: | ---: | ---: | ---: |
| Canyon Modern | low | 177 | 411,207 | 65 | 129,363 |
| Canyon Modern | medium | 226 | 578,410 | 94 | 182,632 |
| Aspen | low | 210 | 532,310 | 123 | 382,981 |
| Aspen | medium | 268 | 822,442 | 155 | 451,082 |
| Modern Farmhouse | low | 146 | 376,843 | 69 | 111,660 |
| Modern Farmhouse | medium | 195 | 531,377 | 102 | 181,691 |
| Palisades 694 | low | 141 | 238,162 | 72 | 123,541 |
| Palisades 694 | medium | 193 | 382,487 | 106 | 194,456 |
| Palisades 1118 | low | 144 | 273,299 | 82 | 127,446 |
| Palisades 1118 | medium | 194 | 448,816 | 114 | 196,056 |

Nine combinations satisfy every ceiling. Aspen medium is over both exterior ceilings and the room draw ceiling. A fresh baseline run reproduced Aspen medium exactly at 268 exterior draws, 822,442 exterior triangles, and 155 room draws.

### Repeated phone switching

The ten-switch probe alternated between Palisades 694 and 1118. It forced JS garbage collection and compared each home with its first warm sample.

| Home | Baseline warm → last heap MiB | Updated warm → last heap MiB | Resident textures on both builds |
| --- | ---: | ---: | ---: |
| Palisades 694 | 28.46 → 30.86 (+8.4%) | 28.09 → 30.62 (+9.0%) | 237 → 241 |
| Palisades 1118 | 28.52 → 31.41 (+10.2%) | 28.05 → 31.18 (+11.2%) | 278 → 282 |

The 10% guard failed on Palisades 1118 in both builds. Absolute retained heap was lower in the updated build at the beginning and end for both homes. Resident textures stayed within the guard and matched the baseline on every switch. [Baseline switch records](/tmp/cuby-shots/desktop-perf-3/phone-memory-baseline/switches.json), [updated switch records](/tmp/cuby-shots/desktop-perf-3/phone-memory/switches.json).

### Browser journey

The combined headed run passed landing, Explore and four switches before Chromium crashed returning to Canyon Modern. Fresh headless runs covered all five public switches, photo render and PNG export, and the Woodland workspace journey. The workspace steps included the render gallery, 360° tour and live handoff, cutaway, furniture edits, save/share, plan editing, Sweet Home 3D export/import, and back/forward through the configuration hash. The brochure export passed in the initial headless run. A separate sandboxed query-link check passed collection selection and browser Back and Forward between the two Palisades plans. The photo save assertion accepts either supported save label while the render moves from preview into review.

The dedicated viewer phase passed Exterior, Walk in, Plan, presentation, exterior and interior design controls, time changes, and guided tour controls. The headless switch, viewer, workspace and photo runs each finished with zero page or console errors. [Switch log](/tmp/cuby-shots/desktop-perf-3/journey-headless-switches/journey.json), [viewer log](/tmp/cuby-shots/desktop-perf-3/journey-viewer-final/journey.json), [workspace log](/tmp/cuby-shots/desktop-perf-3/journey-workspace/journey.json), [photo log](/tmp/cuby-shots/desktop-perf-3/journey-photo/journey.json).
