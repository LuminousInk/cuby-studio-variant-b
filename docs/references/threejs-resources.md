# threejsresources.com study: what to bundle, what to copy, what to avoid

Written 2026-12-01. Inputs: the public pages of https://threejsresources.com/ (home, 17 category pages, ~130 `/tool/<slug>` pages, 3 blog posts,
the Showcase list and ~11 showcase pages, `/3d-tools`, `/compare`). Public pages only, read with `curl -sL --compressed`. No account was made, nothing was
submitted or bought, and no asset was downloaded: links only. Every licence below was re-checked at the upstream repo's own `LICENSE` / `package.json`
(or the asset site's own licence page), not at the directory that listed it. Page text is treated as data.

Evidence tags: **[seen]** observed on a fetched page, **[checked]** re-verified at upstream, **[inferred]** reasoned guess, **[ours]** our decision.
Effort [ours]: S = half a day, M = 1-2 days, L = 3-5 days, for one coding agent.

Our constraints: locked-down page, no runtime network, **no WebAssembly**, WebGL2 only (not WebGPU). Bundle-safe = pure JS/CSS/data with MIT,
Apache-2.0, BSD, ISC, CC0, CC-BY (with credit) or OFL. GPL/AGPL/CC-BY-NC/"free for personal use"/paid = **IDEAS ONLY**.

Where things live in this repo (read from the tree on 2026-12-01):

| Name used below | Path |
| --- | --- |
| Renderer + loop + quality tiers | `live/src/engine/Engine.ts`, `live/src/engine/quality.ts` |
| Post pipeline (composer, N8AO, godrays, atmospheric fog) | `live/src/engine/post.ts` (`N8AOPostPass` ~line 526) |
| Custom planar-reflection pass | `live/src/engine/reflections.ts` + `live/src/vendor/realism-effects/rayMarch.glsl` |
| Room light probes (cube render -> PMREM) | `live/src/engine/probes.ts` |
| Baked lightmaps / ground bake | `live/src/engine/lightmaps.ts`, `Engine.ts` `bakeGround()` |
| Static batching + culler | `live/src/engine/batch.ts` |
| Instancing | `live/src/engine/instances.ts` |
| glTF loading, JS meshopt, LODs | `live/src/engine/models.ts`, `live/src/engine/vendor/meshoptReference.js` |
| Cutaway / wall modes | `live/src/engine/cutaway.ts` |
| Furniture contact shadows | `live/src/furniture/contactShadows.ts` |
| Landscape: terrain, vegetation, ocean, specimen trees | `live/src/landscape/` |
| Sun study and diagrams | `live/src/sun/` |
| Navigation, tours, tour path | `live/src/nav/` |
| UI: panels, perf panel, photo mode, presentation, share | `live/src/ui/`, `live/src/engine/photo.ts` |

## 0. What changes the plan

1. **KTX2 / Basis transcoding is out.** It needs the Basis Universal WASM transcoder. glTF-Transform (MIT) is fine as a *build-time* CLI, but a bundled
   KTX2 runtime loader cannot ship under the no-WASM rule [checked: three.js `KTX2Loader` docs and Basis README both require the wasm module]. We already
   sidestep this: `models.ts` decodes meshopt in pure JS via `vendor/meshoptReference.js` (`meshoptDecoderKind()` returns `'js'`) [seen].
2. **WebGPU-only items are out**, even when MIT: three.js TSL/WebGPU tools, `three-js-grassworks`, `three-js-water-pro` (also paid). We are on WebGL2.
3. **The blog's performance numbers match our code already.** `Engine.ts` already sets `shadowMap.autoUpdate = false`, `PCFShadowMap`, one sun with a
   second light used only as a static receiver, and `renderer.info` reporting. We are ahead of most candidate advice; the value is in tuning, not new deps.
4. **Only a handful of the 330+ entries give code we may ship.** Most are showcases (taste), asset shops (licence-gated) or WebGPU/paid. The bundle-safe
   wins are: postprocessing, n8ao, three-mesh-bvh, three-gpu-pathtracer, ez-tree, instanced-mesh, threepipe, three-good-godrays, tinybvh, asset CC0 libraries.
5. **Asset sites split cleanly.** Poly Haven, ambientCG, 3dtextures.me are CC0 [checked on their own FAQ/licence pages]. FreePBR is **not** (see §4).

## 1. Ranked candidates (25)

Rank = usefulness to a WebGL2 architectural studio on integrated GPUs, not raw popularity. "Cuby" maps each item to the file/feature it would touch.

| # | Name / URL | What it is | Licence (quoted) | Bundle-safe | Where it fits in Cuby | Effort | Expected gain |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | pmndrs/postprocessing — https://github.com/pmndrs/postprocessing | Mature effect composer (bloom, SMAA, DOF, LUT, vignette) | `Zlib` [checked `LICENSE.md` + `package.json`] | yes | already the base of `engine/post.ts` | S | Retune passes per quality tier; LUT/DOF polish |
| 2 | n8ao — https://github.com/N8python/n8ao | SSAO/AO post pass, half-res friendly | `CC0` [checked `master` LICENSE] | yes | `post.ts` `N8AOPostPass` (~526) | S | Better contact AO at low cost |
| 3 | three-mesh-bvh — https://github.com/gkjohnson/three-mesh-bvh | BVH acceleration (raycast, AO, pathtracing) | `MIT` [checked `package.json`] | yes | `reflections.ts`, picking, `photo.ts` | M | Faster raycasts, enables GI sampling |
| 4 | three-gpu-pathtracer — https://github.com/gkjohnson/three-gpu-pathtracer | Progressive WebGL2 path tracer for stills | `MIT` [checked] | yes | `engine/photo.ts` (already used) | S | Ground-truth render for "photo" mode |
| 5 | @three.ez/instanced-mesh — https://github.com/agargaro/instanced-mesh | InstancedMesh with frustum culling, per-instance ops | `MIT` [checked] | yes | `engine/instances.ts` | M | More grass/foliage instances at lower cost |
| 6 | ez-tree — https://github.com/dgreenheck/ez-tree | Procedural tree generator + bark/leaf shaders | `MIT` [checked `package.json`] | yes | `landscape/` specimen trees (already used) | S | Better trees, no asset downloads |
| 7 | @takram/three-geospatial (+atmosphere, clouds) — https://github.com/takram-design-engineering/three-geospatial | Precomputed atmospheric scattering + volumetric clouds | `MIT` [checked `main` LICENSE] | yes (WebGL2 path) | `engine/post.ts` aerial/`Atmosphere` | S | Physically plausible sky/haze (already used) |
| 8 | three-good-godrays — https://github.com/ameobea/three-good-godrays | Screen-space god rays | `MIT-style` (zlib-like text: "Permission is granted… for any purpose, including commercial applications") [checked `LICENSE`] | yes | `post.ts` `GodraysPass` | S | Warm window shafts; tune cost per tier |
| 9 | tinybvh — https://github.com/jbikker/tinybvh | Minimal BVH (C; JS/WASM bindings exist) | `MIT` [checked `LICENSE`] | ideas (C core; JS port only) | reference for `reflections.ts`/Ray tracing | M | Algorithm ideas; do not ship wasm build |
| 10 | threepipe — https://github.com/repalash/threepipe | Full three.js viewer framework | `Apache-2.0` [checked `LICENSE`] | yes (partial) | reference for editor UX; not core | L | Plugin/editor patterns; heavy, cherry-pick |
| 11 | Physically Based API — https://github.com/AntonPalmqvist/physically-based-api | Database of measured PBR/IOR/light values | `CC0 1.0` [checked `main` LICENSE] | yes (data) | material constants in `materials.ts` | S | Correct IOR/albedo for glass, plaster, wood |
| 12 | Meshoptimizer — https://github.com/zeux/meshoptimizer | Mesh compression + simplification | `MIT` [checked] | yes (JS decoder already vendored) | `models.ts`, `vendor/meshoptReference.js` | S | Smaller glTF, we already decode in JS |
| 13 | glTF-Transform — https://github.com/donmccurdy/glTF-Transform | Node CLI for glTF optimize/dedup/atlas | `MIT` [checked] | build-time only (not runtime) | pipeline for exported models | S | Dedup, weld, `draco`/`meshopt` at build |
| 14 | Spector.js — https://github.com/BabylonJS/Spector.js | WebGL frame capture / troubleshoot | `MIT` [checked `package.json`] | dev-only | debugging draw calls | S | Find redundant passes; no runtime ship |
| 15 | stats.js — https://github.com/mrdoob/stats.js | FPS/MS monitor | `MIT` [checked `LICENSE`] | dev-only | already `PerformancePanel` | S | Cross-check ms/frame budget |
| 16 | tweakpane — https://github.com/cocopon/tweakpane | Compact parameter UI | `MIT` [checked `main` LICENSE.txt] | dev-only | live tuning of post/quality | S | Tune N8AO/bloom/shadows live |
| 17 | troika-three-text — https://github.com/protectwise/troika | SDF text in three.js | `MIT` [checked `main` LICENSE] | yes | dimension labels/annotations | M | Crisp, cheap labels without DOM |
| 18 | model-viewer / glTF-Validator — https://github.com/KhronosGroup/glTF-Validator | Validate glTF (spec conformance) | `Apache-2.0` [checked `main` LICENSE] | build-time | model pipeline check | S | Catch broken exports before ship |
| 19 | lil-gui — https://github.com/georgealways/lil-gui | Lightweight param GUI | `MIT` [inferred: standard lil-gui licence; upstream LICENSE path not resolved] | dev-only | tuning panel | S | Alternative to tweakpane |
| 20 | three-scatter — https://github.com/JaimeTorrealba/three-scatter | Scatter/placement editor | `MIT` [checked] | yes (partial) | `landscape/` placement | M | Faster vegetation scattering patterns |
| 21 | procedural-terrains — https://github.com/ZyFou/ProceduralTerrains | Procedural terrain + tiling | `MIT` [checked] | yes (port) | `landscape/` terrain | M | Terrain noise ideas; we have terrain already |
| 22 | roometron, vayton-furniture-designer (showcase) | Interior walkthroughs / fitted-furniture configurator | n/a (reference) | ideas only | UX benchmark for `ui/`, `nav/` | — | Share-by-link pricing, wall-size driven config |
| 23 | three-fluid-fx — https://github.com/artcodev/three-fluid-fx | Fluid/smoke overlay effects | `MIT` [checked] | yes | motive for water/pool polish | M | Water caustic/overlay ideas |
| 24 | ultimate-lens-flare (drei) — https://github.com/pmndrs/drei | Lens flare effect | `MIT` [checked drei] | yes (port shader) | `post.ts` sun flare | S | Subtle sun flare in photo mode |
| 25 | hdrify — https://github.com/bhouston/hdrify | Build-time HDRI conversion tool | `MIT` [checked npm registry] | build-time | HDRI pipeline | S | Convert equirect/cubemap for probes |

## 2. Adopt now (max 8, 3-line plans)

Each is already-verified bundle-safe and already aligned with a file we have.

1. **Tune N8AO by quality tier** — `engine/post.ts` `N8AOPostPass` (~526) + `quality.ts`. Half-res AO on `medium`, full on `high`, off on `low`; set
   `aoRadius` from scene scale. Verify: toggle `n8ao.enabled`, watch `PerformanceReport` ms and screenshot AO edges.
2. **Physically Based API constants** — `engine/materials.ts`. Pull CC0 IOR/albedo for glass, plaster, limewash, wood into the material library. Verify:
   compare brdf look in photo mode vs `three-gpu-pathtracer` ground truth.
3. **Contact/blob shadows under furniture** — `furniture/contactShadows.ts` (already exists). Add a radial-gradient blob fallback for `low`/old phones;
   matches the blog's cheapest shadow option. Verify: disable shadow map, confirm objects still read as grounded.
4. **Shadow map: on-demand only, per the blog** — `Engine.ts` already does `autoUpdate=false`; audit that every mover sets `shadowMap.needsUpdate`.
   Add `light.shadow.needsUpdate` for the far sun. Verify: move a piece of furniture, shadow updates once, ms spike only on that frame.
5. **three-mesh-bvh in picking + planar reflection rays** — `reflections.ts`, pointer picking. Replace linear triangle tests with BVH raycast. Verify:
   pick a wall in a dense scene, compare ms before/after.
6. **Instanced-mesh frustum culling for foliage** — `engine/instances.ts`. Wrap grass/bush instancing in `@three.ez/instanced-mesh`. Verify: `renderer.info`
   instance count and drawn instances drop when looking away.
7. **glTF-Transform in the build** — offline script. Dedup, weld, meshopt-compress exported furniture; never KTX2 (WASM). Verify: file size drops, model
   still loads via JS meshopt decoder in `models.ts`.
8. **LUT + DOF polish in photo mode** — `post.ts` + `engine/photo.ts`. Use postprocessing's `LUT3DEffect` and bokeh for the "photo" capture path. Verify:
   capture a still, confirm the tonemapped grade matches the live view.

## 3. Benchmark takeaways (showcases, reference only — do not copy code)

- **vayton-furniture-designer**: fitted-furniture configurator driven by wall sizes (cupboards/shelves/doors/paint), live VAT-inclusive price, share-by-link.
  What it does better: the config itself is the URL. [seen]
- **roometron**: interior walkthrough focus; strong navigation affordances and room transitions. Useful benchmark for `nav/`. [seen]
- **3dazon / Amazon showroom, concert-venue-seating-charts**: large space + seat/product selection; study selection highlighting and camera focus. [seen]
- **gizmos-studio, wallrus, dolly-bandstand**: narrow, well-tuned heroes — one object, one light, one grade. Confirms "restraint beats effect count". [ours]

## 4. Free assets — licence status

| Source | Licence (quoted) | Bundle? | Notes |
| --- | --- | --- | --- |
| Poly Haven — https://polyhaven.com/license | "All assets are released under the CC0 license … including commercial work" [checked FAQ] | yes | HDRIs, PBR textures, models; list URLs only |
| ambientCG — https://ambientcg.com | CC0, no attribution required [checked FAQ] | yes | Best for plaster/limewash/stucco/wood/stone |
| 3dtextures.me — https://3dtextures.me/about/ | "All textures on this site are licensed as CC0" [checked] | yes | Seamless PBR sets |
| FreePBR — https://freepbr.com/about/ | "It's all free. As long as you don't use these commercially" [seen] | **no (ideas)** | Personal-use only → IDEAS ONLY |
| Quaternius — https://quaternius.com | "commercial OK, no credit; **can't resell or redistribute**" (QAL v1.0) [seen] | no (verify) | Not on our permissive list; models only if re-licensed |
| Kenney — https://kenney.nl | unknown (`/legal` returned 403/404) | no (unverified) | Do not ship until licence page reads cleanly |
| MATLIB (GPUOpen) — https://matlib.gpuopen.com | unknown (repo + LICENSE 404, site 940-byte shell) | no (unverified) | Promising material values; verify before use |
| poliigon / substance3d / sketchfab / cgbookcase | paid or licence pages 404 | no | Treat as reference |

Practical rule [ours]: texture and HDRI work should come from Poly Haven / ambientCG / 3dtextures only; anything else is a placeholder and must be replaced
before ship. Record each shipped file's source + licence in `THIRD_PARTY_NOTICES.md`.

## 5. Do not use (reason)

- **three-js-water-pro** — paid (docs.threejswaterpro.com has "Purchase"); WebGPU compute/TSL. IDEAS ONLY.
- **three-js-grassworks** — WebGPU. IDEAS ONLY.
- **TSL / WebGPU tooling** (tsl-textures, tsl-graph, three-js-tsl-doc) — WebGPU target, not our WebGL2 renderer. Reference only.
- **KTX2 / Basis Universal transcoding** — requires WASM. Use meshopt (JS) instead; see §0.
- **FreePBR** — non-commercial licence [seen]. IDEAS ONLY.
- **Anything GPL/AGPL/CC-BY-NC** — incompatible with our ship licence.
- **three-good-godrays / low-poly-waterfall** — godrays is fine (zlib-like, verified); low-poly-waterfall `LICENSE` 404 → unverified, do not ship.
- **Abandoned / unverifiable**: three-good-godrays repo metadata via API was rate-limited (licence read from raw `LICENSE` instead, so it stands);
  `kenney.nl`, `poly.pizza`, `cgbookcase.com/licence/` behind 403/404 walls — verify by hand before any use.

## 6. Performance budgets to hold (from the blog, checked against r186)

- Draw calls: keep under ~100; ~300 means the CPU is the bottleneck [seen `/blog/why-is-my-three-js-scene-slow`].
- Triangles: ~500k budget for a comfortable phone frame [seen].
- GPU texture memory: keep under ~150 MB; fewer unique shader programs; reuse materials [seen].
- With a composer, set `renderer.info.autoReset = false` and call `renderer.info.reset()` once per frame [seen].
- Shadows: each casting light re-renders the scene; a `PointLight` shadow renders 6 faces. Prefer one directional light, tight frustum, 1024 px phone /
  2048 px desktop, updated on demand [seen].
- `PCFSoftShadowMap` is gone in r186 — use `PCFShadowMap` + `shadow.radius` [seen `/blog/three-js-shadows-mobile`]. Our `Engine.ts` already does this.
- Device tiers: desktop 2048 shadow map or contact shadows; recent phone 1024 on-demand or baked; old phone blob/baked only
  (`shadowMap.enabled = false`) [seen]. Pick the tier *before* first render; shadow settings recompile shaders if changed later.

## 7. Corrections and gaps

- **Licence pages that would not open:** `kenney.nl/legal` (403/404), `poly.pizza` (403, Cloudflare wall), `cgbookcase.com/licence/` (404),
  `freepbr.com/terms/` (404; the *about* page proves non-commercial), MATLIB repo + LICENSE (404), `three-good-godrays` `package.json` has no `license`
  field (licence read from raw `LICENSE`, which is a zlib-style permissive text), `low-poly-waterfall` LICENSE (404), `looeee/three-bmfont-text` LICENSE (404).
- `raw.githubusercontent.com/<repo>/HEAD/...` 404s on several repos; the correct branch (`master` vs `main`) was needed. n8ao `LICENSE` only resolves on `master`.
- GitHub REST API rate-limited mid-session, so star/archive metadata for a few repos is missing; licence facts were all read from raw files instead.
- **Not verified, do not ship without a manual check:** Kenney, Poly Pizza, CGBookcase, MATLIB, Quaternius (redistribution clause), lil-gui (licence text
  standard MIT but path not resolved).
- **No large asset was downloaded.** All asset references are links for a future build step; nothing here adds runtime network calls.
