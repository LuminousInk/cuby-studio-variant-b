# Intel Arc performance, phase 3

The baseline is `9312d2c`. Browser measurements use the packaged app under the artifact CSP in Chromium. SwiftShader supplied the graphics implementation. The desktop measurements substituted an Arc A750 renderer string to select the hardware presets. Draw and program counts are observable in this setup. Arc A750 FPS requires the physical GPU.

## Directive status

| Item | Status | Implementation |
| --- | --- | --- |
| Fixed practical and window lights | Done | Six practical spot slots, two practical point slots, one task spot, and the existing tier-specific allocation of one or three window areas stay attached to the live scene. Selection favors the occupied room and then camera distance. Dusk changes intensity. Daylight windows retain their authored size, orientation, and strength. Landscape and fireplace lights also stay in the shader layout when inactive. |
| Exterior light shader work | Done | Exterior shell and coastal ground shaders omit the window LTC loop. Inactive point and spot lights return before attenuation, fragments outside their range skip direct BRDF work, and interior pixels skip LTC for zero-intensity windows. |
| Model queue and scatter | Done | Model groups deduplicate by asset key and serialized options. The full-detail path keeps each original group's variant offset, and the lower-detail path keeps its existing shared variant order. The spacing grid preserves the original candidate and acceptance order. |
| Desktop High instancing | Adapted | High uses the existing `@three.ez/instanced-mesh` pipeline for procedural vegetation, including specimen trees, full-detail repeated scans, lawn cards, and eligible repeated furniture. Repeated High groups build per-instance BVHs. A single plant placement uses its own bounds. Furniture receivers keep the original per-level fixture batching. |
| Desktop High culling and terrain | Done | The main view applies the existing wall occlusion and static batch culling. The existing LA listing path keeps its specialized wall and bath handling. GroundBake runs at 2048 × 2048, uses HalfFloat on supporting WebGL devices, and blends analytic detail over 7–15 m. |
| Thin transmission | Done | During desktop camera motion, eligible thin furniture glass uses the existing opaque-scene copy. Still frames and captures use the original materials. |
| Background shadow coalescing | Done | While background streaming is active, shadow submissions are spaced by at least 500 ms. Completion schedules the final refresh. A shadow-only pass submits full caster geometry before main-camera frustum and wall culling. |
| Phase 4 | Skipped | This work covers Phase 3. |

The scatter comparison used identical sources and seed for a concave polygon. Both versions accepted the same 2,657 coordinates in the same order and made 67,032 PRNG calls. Distance checks fell from 25,453,664 to 61,524. [Scatter comparison](/tmp/cuby-shots/perf-arc-2/scatter.json).

## Desktop High measurements

Canyon Modern ran at 820 × 620 CSS pixels and 475 × 359 drawing-buffer pixels. The draw counter included submissions made with the main camera and excluded post, probe and shadow draws. Program totals are resident WebGL programs at the same point in each trace.

| Daylight view | Draws | Triangles | Resident programs |
| --- | ---: | ---: | ---: |
| Terrace exterior | 409 → 257 | 1,044,526 → 937,690 | 126 → 101 |
| Great Room | 142 → 109 | 307,642 → 279,766 | 177 → 107 |
| Primary Suite | 120 → 96 | 289,411 → 244,636 | 187 → 108 |

The baseline's visible light counts moved from 0/0/0 spots/points/areas at the exterior to 0/0/3 in daylight rooms, then grew to 19/8 punctual lights when practicals switched on. The updated live shaders used 16/3/3 throughout. In the Great Room, active area slots toggled 2 → 0 → 2 at the same camera pose, with zero program creation or deletion. Going to the Primary Suite moved both lit window slots, and the night point slots changed fixtures when returning to the Great Room. The first Great Room and Primary Suite visits created 51 → 6 and 10 → 1 programs respectively. The updated trace created one program at the first practical-light transition, then zero on the return to the Great Room, window toggle and exit. The shader sources confirm a single live light-count signature throughout the updated run. First-use material and pass programs still occur. [Baseline desktop trace](/tmp/cuby-shots/perf-arc-2/desktop-before.json), [updated desktop trace](/tmp/cuby-shots/perf-arc-2/desktop-verified.json).

| Instancing metric | Baseline | Updated |
| --- | ---: | ---: |
| Streamed scan groups | 17 | 6 |
| Vegetation stock instanced meshes | 165 | 7 |
| Vegetation InstancedMesh2 batches with BVHs | 0 | 76 of 130 |
| Furniture InstancedMesh2 batches with BVHs | 0 | 52 of 52 |
| Lawn stock instanced meshes | 53 | 0 |
| Lawn InstancedMesh2 batches with BVHs | 0 | 2 of 2 |

The vegetation batches include olive, oak, eucalyptus, pine and jacaranda specimen meshes. The furniture batches cover 188 instances. The recorded terrain cache was 2048 × 2048 with Three.js HalfFloatType. [Batch inventory and terrain target](/tmp/cuby-shots/perf-arc-2/desktop-verified.json).

The streaming trace submitted eight shadow refreshes on the baseline and six on the update, including one opening refresh in each. The shortest interval between updated background submissions was 705 ms. In a controlled burst at 0, 100, 300, 499, 500, 900 and 1000 ms, seven invalidations produced seven → three submissions. The updated submissions occurred at 0, 500 and 1000 ms. The trace recorded shadow submission before wall culling on each of those frames, and wall culling also ran on the intervening frames. [Baseline stream](/tmp/cuby-shots/perf-arc-2/desktop-before.json), [baseline controlled burst](/tmp/cuby-shots/perf-arc-2/focused-before.json), [updated stream and burst](/tmp/cuby-shots/perf-arc-2/desktop-verified.json).

The side-by-side desktop captures show the exterior planting, facade, interior furnishings and window lighting at the same stations. The practical-light capture isolates fixture changes at a fixed sky state. [Baseline terrace](/tmp/cuby-shots/perf-arc-2/desktop-before-hero-day.png), [updated terrace](/tmp/cuby-shots/perf-arc-2/desktop-verified-hero-day.png), [baseline Great Room](/tmp/cuby-shots/perf-arc-2/desktop-before-great-day.png), [updated Great Room](/tmp/cuby-shots/perf-arc-2/desktop-verified-great-day.png), [updated practicals](/tmp/cuby-shots/perf-arc-2/desktop-verified-great-night.png).

The private LA Rebuild trace kept the same 16/3/3 signature from the living room through the windowless bath and out to the street. Active window lights were 2 → 0 → 0. Task-spot intensity was 0 → 3 → 0. With a compatible thin surface in the motion check, two meshes switched materials on the moving frame, zero switched after holding the camera steady, and the original material was restored after each draw. [Task light and thin transmission trace](/tmp/cuby-shots/perf-arc-2/desktop-la.json), [bath capture](/tmp/cuby-shots/perf-arc-2/desktop-la-bath-day.png).

## Verification

TypeScript and the complete Vitest run passed with 398 passes and 3 skips across 68 files. Both builds passed. The private build produced 393 files and the public build produced 370. Both contained zero WASM files. The public build excluded the LA Rebuild files. The golden files, Cycles lightmap code and Vite stripping rules have no changes. [Vitest](/tmp/cuby-shots/perf-arc-2/test-final.log), [private build](/tmp/cuby-shots/perf-arc-2/private-build.log), [public build](/tmp/cuby-shots/perf-arc-2/public-build.log).

The private LA Rebuild High interior audit covered all five packages with zero errors and zero warnings. The paired empty-view audit covered 39 California Modern station and viewport combinations. Bare-floor coverage, largest-blob coverage and the empty-view verdict matched exactly on all 39. [Interior audit](/tmp/cuby-shots/perf-arc-2/interior-validate/interior-validation.json), [baseline empty-view](/tmp/cuby-shots/perf-arc-2/empty-before/empty-view.json), [updated empty-view](/tmp/cuby-shots/perf-arc-2/empty-after/empty-view.json).

The public QA journey passed the landing carousel, Explore, all five public home switches and browser Back and Forward. The Canyon Modern rerun exercised the viewer, guided tour, PNG export, brochure PDF, gallery, editor, Sweet Home 3D import and export, and share history. The initial tour-to-photo check found a path-tracer error when a dusk bollard overlay was visible. The overlay now uses the existing raster-only flag. The photograph still receives the bollards' spot lighting. The software run's chair-rotation step waited on the persistent graphics banner. All 21 steps passed on the hardware-preset workspace rerun, including chair rotation. A separate 13-step photo journey rendered and exported PNGs for Aspen, Modern Farmhouse, Palisades 694 and Palisades 1118. Both completion runs recorded zero browser errors. [Landing and switches](/tmp/cuby-shots/perf-arc-2/journey/journey.json), [tour and exports](/tmp/cuby-shots/perf-arc-2/journey-woodland/journey.json), [workspace rerun](/tmp/cuby-shots/perf-arc-2/journey-workspace/journey.json), [remaining photo exports](/tmp/cuby-shots/perf-arc-2/journey-photo/journey.json).
