# Intel Arc performance, Phase 4

The baseline is `9960ab9`. It includes the merged Variant A controls and desktop dock. This phase changes UI and CPU work. Phases 1–3 remain in their existing reports. Browser traces use Chromium with SwiftShader in the sandboxed artifact iframe. An Arc A750 renderer string selects the desktop hardware-preset code. Counts and results are observable in this setup. Physical Arc FPS and driver timings require the card.

## Directive status

| Item | Status | Implementation |
| --- | --- | --- |
| Committed hour and persistence | Done | Live slider input stays in the time control and reaches the renderer at its existing frame cadence. The engine emits the committed hour even when it already displayed that value. App state updates on commit. The encoded configuration is memoized and automatic history and storage writes share a 250 ms timer. Explicit home changes and page hide flush pending writes. Browser navigation cancels obsolete writes. |
| Overlays and layout groups | Done | Build & Buy and the Sun study use the engine's scene-overlay observer. Resize observations update toolbar dimensions and room-label measurements. Labels batch DOM reads before writes and retain their authored focus order. Motion layout groups sit around the chip lists that use shared selection indicators. |
| Glass compositor | Done | Floating drawers have layout, style and paint containment. Room labels use a tinted background. Medium, Low and Arc sessions switch glass blur off via the app's DOM dataset during camera movement. |
| Pointer work and wall drags | Done | Build & Buy, the catalog drag, and PlanCanvas use the latest pointer sample per animation frame and resolve the terminal position on release. Furniture picking reuses scratch boxes and vectors within the scan. Plan edits preview in 2D and install the shell on release. The separate explicit furniture proposal keeps its 3D preview. |
| Walk updates | Adapted | Main already includes yaw and pitch inertia in `Navigator.moving`. Stationary feet now skip floor and room queries. Changes to position, vertical settling, or a newly installed world refresh those queries. |
| Staged furniture rays | Done | Sofa and worktop queries prefilter by per-mesh world bounds and use indirect BVHs on dense geometry. The first visible surface still decides whether a prop fits. Sofa rows reuse the start and front-edge heights for the cloth overhang. |
| Contact shadows | Adapted | Upright meshes prefilter with the mesh-local Y component. Tilted support geometry uses the complete Y row. A per-geometry WeakMap caches patch arrays with the relative transforms, scale, companion meshes and cutoff needed to preserve cross-mesh clustering. |
| Navigation BVHs | Done | The initial navigation stage builds only walkable and terrain trees. Dense pick targets use the existing ray-gated lazy BVH path. New trees keep indirect indexing. |
| Resource release and chunks | Done | Full world release disposes the material preview studio. Share and File load ExportMenu on demand. The credits panel loads full model credits on demand. Catalog title lookups use a build-generated title projection. |
| Texture decode | Adapted | Exterior atlas tiles use asynchronous bitmap cropping from a shared decoded atlas. Each slot is shared by its sampling variants. The bitmap flips vertically before WebGL upload, matching the canvas path. Canvas cropping remains available when bitmap cropping fails. Existing material-pack and lightmap decodes retain their worker paths. |
| Meshopt and FloorSolver | Done | The existing blob asset worker runs the JavaScript meshopt reference decoder and transfers the output. Whole-home furnishing runs the floor search in a separate blob worker. Real model bounds and candidate postprocessing remain on the main thread. Both use the existing JavaScript implementations as fallbacks. The floor search retains its seeds, constraints and wall-clock budget. |

## Paired measurements

The scripted slider sent eight distinct updates, applied one Engine queue sample per update, and then released. The three pointer bursts delivered 120 events each before the next animation frame. Software rendering was paused for the input counters.

| Canyon Modern measurement | Baseline | Phase 4 |
| --- | ---: | ---: |
| App renders during eight live time samples | 8 | 0 |
| TimeControl renders during those samples | 14 | 8 |
| App renders on release | 0 | 1 |
| Artifact storage writes during scrub | 16 | 0 |
| Artifact storage writes after release | 0 | 1 |
| Web history replacements during scrub | 8 | 0 |
| Web history replacements after release | 0 | 1 |
| Build & Buy previews per 120 pointermoves | 120 | 1 |
| Catalog drag previews per 120 pointermoves | 120 | 1 |
| Plan hover hit tests per 120 pointermoves | 120 | 1 |
| Plan wall preview calculations across 360 moves | 360 | 3 |
| App renders during the plan drag | 1 | 0 |
| PlanCanvas renders during the plan drag | 5 | 5 |
| Shell rebuilds during the plan drag / after release | 1 / 0 | 0 / 1 |
| Eager navigation BVHs, count | 27 | 8 |
| Eager navigation BVH build CPU time, one run | 33.1 ms | 28.7 ms |
| Floor queries across 30 stationary walk frames | 30 | 0 |
| Room queries across 30 stationary walk frames | 30 | 0 |
| Opening draws / triangles | 40 / 60,065 | 40 / 60,065 |
| Settled exterior draws / triangles | 164 / 393,615 | 164 / 393,615 |
| Staging mesh-ray calls across Canyon Modern worktop and prop samples | 961 | 276 |
| Sun study callbacks across 10 paused browser frames | 10 | 0 |

The Sun study and Build & Buy each remove one self-scheduling rAF loop. Cancelling a catalog drag discarded the pending preview. The updated contact patch cache recorded 5 hits and 47 misses on opening, then 33 hits and 19 misses on the measured wall rebuild. [Baseline web trace](/tmp/cuby-shots/perf-arc-3/before-woodland-modern-web.json), [Phase 4 web trace](/tmp/cuby-shots/perf-arc-3/after-woodland-modern-web.json), [baseline artifact trace](/tmp/cuby-shots/perf-arc-3/before-woodland-modern-artifact.json), [Phase 4 artifact trace](/tmp/cuby-shots/perf-arc-3/after-woodland-modern-artifact.json), [catalog drag trace](/tmp/cuby-shots/perf-arc-3/catalog-drag.json).

The stationary walk pose matched within floating-point precision. During a mouse drag the updated desktop dock computed `backdrop-filter: none`, then restored the 18 px blur after damping settled. [Navigation and compositor trace](/tmp/cuby-shots/perf-arc-3/navigation.json).

The public Low phone smoke test used a 390 × 664 drawing buffer at DPR 1 and an Adreno renderer string. The settled Canyon Modern exterior submitted 179 draws and 414,245 triangles in both builds. [Phone trace](/tmp/cuby-shots/perf-arc-3/phone.json).

The private LA Rebuild home exercised the tailored throw on its scanned sofa. World sample rays fell from 704 to 574 and mesh raycast calls fell from 4,226 to 3,210. The generated throw position buffer matched bit for bit. The single staging interval took 189 ms before and 317 ms after, including first-use BVH construction and contention with the software renderer. That trace establishes less raycast work and matching output. LA's eager navigation builds fell from 29 to 7, taking 52.8 ms before and 22.1 ms after. Its opening frame remained at 43 draws and 56,718 triangles. [Baseline LA trace](/tmp/cuby-shots/perf-arc-3/before-la-rebuild-web.json), [Phase 4 LA trace](/tmp/cuby-shots/perf-arc-3/after-la-rebuild-web.json).

By scene settle, 380 of 380 Meshopt jobs completed on the worker and returned 2,919,756 bytes. A sampled 3,072-byte stream produced the same byte hash on the worker and in the original main-thread decoder. The floor test furnished Canyon Modern's empty Primary Bath with a vanity, toilet and shower. The full serialized output, including poses and the report, matched between the local and worker runs. End-to-end time was 185.8 ms locally and 202.6 ms with the worker in that run, including worker startup and cloning. The measured benefit is moving the search away from the UI thread. The browser recorded zero CSP violations. [Worker and parity trace](/tmp/cuby-shots/perf-arc-3/after-woodland-modern-artifact.json).

Four 512-pixel slots across the color, normal and ARM exterior atlases had zero differing RGBA channel values against the canvas crop after accounting for the vertical upload orientation. [Texture crop trace](/tmp/cuby-shots/perf-arc-3/crop.json).

## Builds and checks

| Output | Private baseline | Private Phase 4 | Public baseline | Public Phase 4 |
| --- | ---: | ---: | ---: | ---: |
| Entry JS, kB | 1,528.45 | 1,487.81 | 1,531.07 | 1,490.42 |
| Engine JS, kB | 993.97 | 993.67 | 993.37 | 993.08 |
| EditorPanel JS, kB | 352.34 | 354.08 | 352.34 | 354.10 |
| Total JS, kB | 5,561.98 | 5,606.44 | 5,527.33 | 5,571.82 |
| Files | 393 | 398 | 370 | 375 |
| WASM files | 0 | 0 | 0 | 0 |

On-demand chunks are 46.83 kB for full model credits, 21.12 kB for the furnishing client and its inline worker, 4.73 kB for the Meshopt fallback and 2.10 kB for ExportMenu. The public build remains below the 512-file cap and strips LA Rebuild. Both builds start inline workers through blob URLs and remove Vite's data-URL fallback.

Typecheck, Vitest, the private build and the public build passed. Vitest recorded 417 passing tests and 3 skips. The Cycles lightmap implementation, golden fixtures and landscape generators have no changes. The implementation reuses the existing MIT-licensed three-mesh-bvh and meshoptimizer reference decoder, and the existing Apache-2.0 Holodeck FloorSolver port. [Typecheck](/tmp/cuby-shots/perf-arc-3/typecheck-final.log), [Vitest](/tmp/cuby-shots/perf-arc-3/test-final.log), [private build](/tmp/cuby-shots/perf-arc-3/final-private.log), [public build](/tmp/cuby-shots/perf-arc-3/final-public.log).

The public QA journey completed the landing carousel, Explore, all five home switches, and browser Back and Forward. The Canyon Modern run passed 38 of 39 steps, including navigation, time controls, the guided tour, PNG export, gallery, cutaway, furniture editing, share reload, the plan editor, Sweet Home 3D import and export, and hash history. The brochure exceeded that run's 100-second download timeout. It exported a valid PDF in 109 seconds in the dedicated brochure run, after a roof finish change. These runs recorded zero console errors, page errors or CSP violations. [Public landing and switching trace](/tmp/cuby-shots/perf-arc-3/journey/journey.json), [Canyon Modern journey](/tmp/cuby-shots/perf-arc-3/journey-woodland/journey.json), [brochure rerun](/tmp/cuby-shots/perf-arc-3/journey-brochure/journey.json).

The final public build passed `qa-controls --verify`, covering orbit and walk hints, left and right drag, wheel and trackpad zoom, walk look, Shift-before-W speed, plan, room entry, cutaway and the tour. Holding Shift before W moved 0.32 m over six scripted walk frames. The screenshots show the four-button desktop dock at the exterior and in the Great Room. [Controls trace](/tmp/cuby-shots/perf-arc-3/controls-final/path.json), [headed desktop opening](/tmp/cuby-shots/perf-arc-3/controls/01-opening.png), [Great Room](/tmp/cuby-shots/perf-arc-3/controls-final/03-walk-start.png).
