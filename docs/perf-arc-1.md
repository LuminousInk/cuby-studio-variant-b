# Intel Arc performance, phases 1 and 2

Compared with `68b785a`, using the packaged app in Chromium's sandboxed iframe with artifact CSP. Browser diagnostics used SwiftShader. The hardware-preset runs injected an Arc A750 renderer string so the renderer took the desktop hardware path. These runs measure submitted draws, program creation and target allocations. Arc A750 FPS and driver-side Early-Z behavior require the physical card.

## Directive status

| Item | Status | Change and verification |
| --- | --- | --- |
| 1.1 Arc classification | Done | Generic Arc and DG2, A-series and B-series identifiers classify as discrete. The D3D11 flag accepts both `D3D11` and ANGLE's `Direct3D11` spelling. The Vitest table covers 19 renderer strings. |
| 1.1 Software fallback | Done | A failed caveat check or a recognized software renderer locks the live viewer to Low, caps DPR at 0.75 and leaves AO, aerial/volumetric clouds, shafts, SSR and lawn meshes out. The banner stays visible in the viewer and gives browser and system settings to check. |
| 1.2 Active frames and idle history | Adapted | The loop measures stationary refinement, lighting changes and tours as well as camera motion. Photo and export rendering are excluded. The existing `pause()` behavior excludes idle gaps, retaining short-burst evidence while discarding intervals older than a long pause. |
| 1.2 Emergency reductions | Done | With synthetic intervals and no timer-query extension, 92 ms for six intervals now advances 0 → 3. A 20-interval window at 35 ms advances 0 → 1, and 55 ms advances 0 → 2. The baseline remained at stage 0 at all three checkpoints. Tests also cover the warm-up gate, preset lock, clipping to the stage limit and recovery. |
| 1.2 Pass-first stages | Adapted | Stages follow the directive order and omit unavailable passes and preset no-ops. An Arc High session with `clouds=1` uses half-resolution AO, clouds off, shafts off, SSR off, 0.85 render scale, 2048 shadows, AO off, 0.72 scale with half-size probes and 0.6 density, then 1024 shadows with aerial off and 0.60 scale. Desktop depth passes already start with MSAA off. |
| 2.1 MSAA, foliage and AA | Adapted | Composer MSAA stays at 0 on the desktop depth pipeline. Desktop cutouts use hashed alpha via the Engine landscape mount path, which also covers lawn and terrain. The existing Halton/CAS accumulation now refines for 16 frames at a fixed desktop resolution. SMAA runs on interactive frames and gives way to accumulation through a uniform. |
| 2.2 Motion shader churn and AO | Done | `setMoving()` only switches the medium-tier bloom texture. All desktop AO disables transparency detection and caps the outdoor denoise radius at 8. Above 2.1 million drawing-buffer pixels, AO uses half resolution by default. The drag trace below records program objects created and deleted. |
| 2.3 Clouds and godrays | Adapted | Desktop defaults to the existing analytical `fairClouds` sky. High accepts `?clouds=1` to render the 3D layer at 0.5 scale with temporal upscaling, using the medium preset during motion and an unjittered scene projection while the temporal cloud layer is active. Godrays use 32 maximum steps, with fixed options at construction and subsequent parameter updates only when density changes by more than `5e-5`. |
| 2.4 Framebuffers and probes | Adapted | Desktop uses a constant drawing-buffer size between governor transitions, including when a reduced scale is active. Disabled accumulation and SSR targets pick up a new size on their next render. Interactive room probes render one face per frame and publish after PMREM. The existing probe test also verifies that immediate capture replaces all six faces of a partial probe in a single step. Embedded first frames, comparison stills and view captures use that immediate mode. |
| Phases 3 and 4 | Skipped | Assigned to the subsequent tasks. |

The changes reuse the desktop governor, render-on-demand loop, culling and per-home loading. Landscape generation, PRNG call sites, lightmap code and golden files were untouched. Both builds retain CSP restrictions and contain zero WASM files. The public build contains 370 files and excludes LA Rebuild.

## Draws and programs

Canyon Modern at 960 × 640 CSS pixels, with renderer counts taken from the complete frame. Medium used device DPR 2. High used device DPR 1. The paired Medium captures kept the same house geometry, glazing, planting composition and lighting.

| Preset and view | Draws | Triangles | Resident programs |
| --- | ---: | ---: | ---: |
| Medium exterior | 248 → 246 | 567,139 → 567,137 | 128 → 125 |
| Medium Great Room | 131 → 131 | 220,434 → 220,434 | 226 → 225 |
| High exterior | 461 → 451 | 1,062,120 → 1,058,311 | 122 → 119 |
| High Great Room | 200 → 194 | 342,635 → 338,956 | 215 → 211 |

After warming the Great Room pipeline, four alternating calls to `setMoving()` each replaced one WebGL program on the baseline. The updated renderer created and deleted zero programs across all four transitions. Program totals alone hid the baseline recompiles because each new program replaced an old one. [Baseline trace](/tmp/cuby-shots/perf-arc-1/baseline-medium.json), [updated trace](/tmp/cuby-shots/perf-arc-1/updated-medium.json), [baseline exterior](/tmp/cuby-shots/perf-arc-1/baseline-medium.jpg), [updated exterior](/tmp/cuby-shots/perf-arc-1/updated-medium.jpg).

At 1120 × 700 CSS pixels and DPR 2, with Medium fixed at governor scale 1, the baseline switched from 1680 × 1050 to 1523 × 951 and back on a scripted camera move and settle. It created 14 framebuffers on movement and 16 on settling, with 34 deletions across the two transitions. The updated renderer held 1523 × 951 and recorded zero creations and zero deletions. Of 22 opaque landscape cutout materials, alpha-to-coverage use fell from 3 to 0 and alpha hashing rose from 17 to 22. [Baseline framebuffer trace](/tmp/cuby-shots/perf-arc-1/baseline-fbo.json), [updated framebuffer trace](/tmp/cuby-shots/perf-arc-1/private-fbo.json).

High went from 4 MSAA samples to 0. Alpha-to-coverage fell from 22 cutout materials to 0 and all 22 switched to hashed alpha. At 2,073,600 pixels High AO stayed at full resolution. At 2,200,000 pixels the baseline stayed full and the updated pass switched to half resolution. Outdoor denoise radius went from 12 to 8 and the first draw kept the transparency path disabled. Three shaft-density samples produced 3 → 2 parameter updates and the maximum step count fell from 64 to 32. The ignored delta was about 0.00000245. [Baseline High](/tmp/cuby-shots/perf-arc-1/baseline-high.json), [updated High](/tmp/cuby-shots/perf-arc-1/final-private-high.json).

Seven calls to the stationary Engine loop with synthetic 92 ms intervals kept the baseline at stage 0. The updated loop reached stage 3 with render scale still at 1. AO switched to half resolution and shafts and SSR were disabled. The browser test substituted a no-op scene draw to control the frame intervals. [Stationary governor trace](/tmp/cuby-shots/perf-arc-1/final-private-high.json).

With `clouds=1`, the 3D layer ran at 0.50 scale versus 0.65 on the baseline. The ray-iteration cap went from 125 to 96. All five sampled cloud renders matched the unjittered projection. The governor's cloud toggle stopped the layer and the next scene draw resumed Halton jitter. High exterior submitted 451 draws with analytical clouds and 456 with the 3D layer enabled. [Opt-in cloud trace](/tmp/cuby-shots/perf-arc-1/final-private-clouds.json).

## Software fallback

The browser requested High at 960 × 640 CSS pixels and device DPR 2. The WARP run forced the accelerated context request to fail. The SwiftShader run returned a context and exposed a software renderer string.

| Measurement | Baseline WARP | Updated WARP | Updated SwiftShader |
| --- | ---: | ---: | ---: |
| Tier | High | Low | Low |
| DPR | 2 | 0.75 | 0.75 |
| Draws | 461 | 164 | 164 |
| Triangles | 1,062,120 | 397,983 | 397,983 |
| Resident programs | 122 | 99 | 99 |

AO, volumetric clouds, godrays, SSR and lawn were present on the baseline and absent on both updated runs. Both updated runs displayed the hardware acceleration banner after the scene settled. [Baseline WARP](/tmp/cuby-shots/perf-arc-1/baseline-warp.json), [updated WARP](/tmp/cuby-shots/perf-arc-1/private-warp.json), [updated SwiftShader](/tmp/cuby-shots/perf-arc-1/private-swift.json), [fallback screenshot](/tmp/cuby-shots/perf-arc-1/private-warp.jpg).

## Build and test verification

Phase 1 and the final changes passed TypeScript, Vitest, the private build with `CUBY_PUBLIC=0`, and the public build with `CUBY_PUBLIC=1`. The final Vitest run had 410 passes and 3 skips across 68 files. Git comparison confirmed that the goldens, landscape generators, lightmap implementation and Vite restrictions were untouched.

The initial `tools/qa-journey.cjs` run completed the landing carousel, Explore, all five public switches and browser Back and Forward. That run received SIGTERM later in the viewer section. Separate runs completed all 18 viewer steps, all 21 workspace steps, all 15 photo steps including PNG export for every public home, and the three brochure steps including PDF export after a roof change. Those runs recorded zero console errors, page errors or CSP violations. [Landing and switch trace](/tmp/cuby-shots/perf-arc-1/journey/journey.json), [viewer trace](/tmp/cuby-shots/perf-arc-1/journey-final-viewer/journey.json), [workspace trace](/tmp/cuby-shots/perf-arc-1/journey-final-workspace/journey.json), [photo trace](/tmp/cuby-shots/perf-arc-1/journey-photo/journey.json), [brochure trace](/tmp/cuby-shots/perf-arc-1/journey-final-brochure/journey.json).

## Phone budgets

The public build phone matrix used `tools/qa/phone-budget.cjs` at 390 × 844 and DPR 1. The harness injected an Adreno renderer string for this check so SwiftShader could exercise the accelerated Low and Medium presets. The exterior ceilings are 250 draws and 600,000 triangles. The room ceiling is 150 draws.

| Home | Preset | Exterior draws | Exterior triangles | Room draws | Room triangles |
| --- | --- | ---: | ---: | ---: | ---: |
| Canyon Modern | Low | 177 | 411,203 | 65 | 129,343 |
| Canyon Modern | Medium | 228 | 558,215 | 93 | 170,349 |
| Aspen | Low | 210 | 532,244 | 123 | 382,947 |
| Aspen | Medium | 269 | 816,260 | 160 | 446,936 |
| Modern Farmhouse | Low | 146 | 376,849 | 69 | 111,662 |
| Modern Farmhouse | Medium | 195 | 521,529 | 102 | 172,371 |
| Palisades 694 | Low | 141 | 238,154 | 72 | 123,573 |
| Palisades 694 | Medium | 189 | 363,253 | 106 | 177,024 |
| Palisades 1118 | Low | 144 | 273,301 | 82 | 127,460 |
| Palisades 1118 | Medium | 192 | 418,334 | 119 | 186,970 |

Nine combinations meet all three limits. Aspen Medium exceeds the same three limits documented in the earlier desktop work. A fresh run on the original build with the same phone harness measured 270 → 269 exterior draws, 819,140 → 816,260 exterior triangles, and 160 → 160 room draws. Room triangles matched at 446,936. Canyon Modern Medium matched the original build at all four counts. [Desktop performance 3](perf-desktop-3.md), [phone traces](/tmp/cuby-shots/perf-arc-1/phone), [paired baseline](/tmp/cuby-shots/perf-arc-1/phone-baseline).

A separate headed phone smoke test used the real SwiftShader renderer identity. The viewer displayed the persistent fallback banner at 292 × 498 drawing-buffer pixels and reported 88 draws and 127,899 triangles in the sampled frame. The sample occurred during background streaming. [Headed phone screenshot](/tmp/cuby-shots/perf-arc-1/phone-headed.png), [headed trace](/tmp/cuby-shots/perf-arc-1/phone-headed.json).
