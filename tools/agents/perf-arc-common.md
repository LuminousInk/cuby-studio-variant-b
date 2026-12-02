# OWNER PERFORMANCE DIRECTIVE (verbatim). Highest priority. Execute exactly, phase by phase.
We are experiencing severe FPS drops on desktop (down to 3 FPS on an Intel Arc A750 + 32 GB RAM under Chromium/ANGLE). Execute an exhaustive, multi-phase performance overhaul of `live/` for desktop browsers while strictly preserving all tests and visual invariants.

### NON-NEGOTIABLE INVARIANTS
1. **Cycles Lightmaps (`live/src/engine/lightmaps.ts`):** Never alter vertex/index ordering, geometry fingerprints (`lightmapFingerprint`), or mesh names on `home.lightmapMeshes` or furniture meshes with `userData.lightmapLevel`. Always pass `{ indirect: true }` to `computeBoundsTree` on lightmapped geometries.
2. **Deterministic Goldens:** Do not alter `mulberry` PRNG call counts or sequence in `vegetation.ts`, `lawn.ts`, `terrain.ts`, or `specimenTrees.ts` (`golden-homes`, `golden-landscape`, `lawn-golden`, `terrain-budget`, `golden-materials`, `golden-a/b/c` must pass untouched).
3. **Public Build & Artifact CSP:** Preserve `CUBY_PUBLIC=1` asset/code stripping in `live/vite.config.ts` and do not introduce WASM decoders requiring `wasm-unsafe-eval`.

### Phase 1: GPU Detection, Software-Fallback Safety & Fast-Drop QualityGovernor
1. **`live/src/engine/quality.ts` & `live/src/engine/Engine.ts`:**
   - Update `classifyGpu` / `detectGpu` so Intel Arc discrete GPUs (`/\barc\b|\bdg2\b|\ba[357]\d0\b|\bb5[78]0\b/i`) are explicitly recognized (not lumped into `unknown` or old `integrated`), and expose an `isArcD3D11` flag when `/\barc\b.*d3d11/i` matches `UNMASKED_RENDERER_WEBGL`.
   - When `!accelerated` (browser fell back to SwiftShader / WARP / software WebGL after `failIfMajorPerformanceCaveat: true` returned `null`), force `quality.tier = 'low'`, cap DPR at `0.75`, disable `ao`, `clouds`, `shafts`, `reflections`, and `lawn`, and surface a persistent banner/toast explaining how to enable browser hardware acceleration / discrete GPU selection.
2. **Fix `QualityGovernor` (`live/src/engine/quality.ts`, `live/src/engine/Engine.ts`, `live/src/engine/post.ts`):**
   - Sample frame times in `Engine.loop` on ALL active rendered frames (`!this.photo && !this.capturing`), not only when `moving === true`, and stop calling `this.governor.reset()` when `this.raf` pauses between movements so frame-time history isn't wiped.
   - Add CPU wall-clock emergency fast-drop: if median frame `dt > 80` ms (<12.5 FPS) over 6 frames after `now - this.loadedAt > 1500` (even when `EXT_disjoint_timer_query_webgl2` is unavailable), jump **3 governor stages immediately**; if `dt > 33` ms (<30 FPS) over 20 frames, step 1–2 stages.
   - Rebuild `createPerformanceStages()` in `Engine.ts` so heavy GPU passes shed *before* image resolution turns blurry:
     1. `{ msaa: 0 }`
     2. `{ aoHalfRes: true }`
     3. `{ clouds: false }` (wire into `post.applyPerformance` to disable `VolumetricClouds`)
     4. `{ shafts: false }` (wire into `post.applyPerformance` to disable `GodraysPass`)
     5. `{ ssr: false }` (wire into `post.applyPerformance` to disable `InteriorReflections`)
     6. `{ scale: 0.85 }`
     7. `{ shadowSize: 2048 }`
     8. `{ ao: false }`
     9. `{ scale: 0.72, probeScale: 0.5, density: 0.6 }`
     10. `{ shadowSize: 1024, aerial: false, scale: 0.60 }`

### Phase 2: Post-Processing, MSAA/Early-Z, Volumetric Clouds & FBO Stability
1. **Eliminate HDR MSAA + Depth/AlphaToCoverage Thrashing (`live/src/engine/post.ts`, `Engine.ts`, `vegetation.ts`, `coastal.ts`, `specimenTrees.ts`, `lawn.ts`):**
   - Set `multisampling: 0` on desktop `EffectComposer` whenever depth-reading post passes (`ao`, `reflections`, `shafts`, `clouds`, `aerial`) are active (especially on ANGLE D3D11 / Arc). Use `SMAAEffect` while moving and `AccumulatePass` (16-sample Halton jitter + CAS sharpen) when stationary; ensure foliage materials automatically fall back to `alphaHash = true` / `alphaToCoverage = false` so GPU Early-Z culling stays active on all opaque/alpha-tested foliage.
2. **Stop Shader Recompilations Inside `post.setMoving()` (`live/src/engine/post.ts`):**
   - Remove `this.ao?.setQualityMode(...)` and `this.smaa?.applyPreset(...)` from `setMoving()`—both mutate shader `#define`s and trigger synchronous ANGLE shader recompilations on every camera drag start/stop!
   - Set `ao.configuration.transparencyAware = false` and `Object.assign(ao, { autoDetectTransparency: false })` on ALL desktop tiers (`high` included), cap outdoor `denoiseRadius` to `8`, and default `ao.configuration.halfRes = true` whenever drawing buffer pixels exceed `2_100_000` (1080p+).
3. **Tame `VolumetricClouds` & `GodraysPass` (`live/src/engine/post.ts`, `live/src/engine/volumetricClouds.ts`):**
   - Ensure `VolumetricClouds` always enables `temporalUpscale: true` and `resolutionScale <= 0.5` on desktop, uses `'low'`/`'medium'` preset during camera motion, and does NOT receive `Engine.jitter()`'s sub-pixel sheared `projectionMatrix` when `temporalUpscale` is active (or disable 3D `VolumetricClouds` by default in favor of `SkyMaterial`'s analytical `fairClouds` unless `?clouds=1` / Ultra mode is chosen).
   - In `GodraysPass` (`updateShafts`), set `maxSteps: 32`, configure static options once, and only call `setParams` when `Math.abs(density - this.shaftStrength) > 5e-5`.
4. **Stop `setStillResolution` FBO Reallocation Ping-Pong & Slice Probes (`Engine.ts`, `probes.ts`):**
   - On desktop, stop toggling `setStillResolution` on every mouse move/stop when `dprScale === 1` (rely on `AccumulatePass` sub-pixel jitter at constant render-target size so 15+ `RGBA16F` FBOs are not destroyed/reallocated twice per drag). Guard `AccumulatePass.setSize` and `InteriorReflections.setSize` when disabled.
   - Set `sliceCapture = true` on `RoomProbes` for desktop interactive frames (1–2 cubemap faces per frame) with an `immediate = true` override for `prepareEmbeddedFrame`, `captureComparison`, and `captureView`.

### Phase 3: Eliminate Runtime Light-Count Recompiles, Shader Bloat & Shadow Storms
1. **Fixed-Size Active Light Pool (`live/src/engine/Engine.ts`, `live/src/engine/materials.ts`, `live/src/landscape/groundMaterial.ts`):**
   - Never dynamically `.add()` / `.remove()` `roomLights`, `sconceLights`, `windowSpills`, or `interiorTaskLight`, and never toggle `windowLights.visible` in a way that mutates `NUM_SPOT_LIGHTS`, `NUM_POINT_LIGHTS`, or `NUM_RECT_AREA_LIGHTS` mid-session!
   - Keep a fixed, pre-allocated pool of lights permanently attached to `this.scene` (e.g., max 4–6 `SpotLight`s, 2 `PointLight`s, and `maxWindowLights` `RectAreaLight`s, setting unused slots to `intensity = 0` and updating active slots to the fixtures closest to `camera.position` / current room).
   - Update `excludeRoomLights` in `materials.ts` and `coastalGround` in `groundMaterial.ts` to also strip `RE_Direct_RectArea` from exterior shell and terrain shaders so indoor window area lights never run LTC evaluations on outdoor pixels.
2. **Desktop `high` Instancing, Culling, `GroundBake` & Shadow Coalescing (`Engine.ts`, `vegetation.ts`, `specimenTrees.ts`, `lawn.ts`, `batch.ts`):**
   - Fix `queueModel` in `vegetation.ts` to always deduplicate by `key + JSON.stringify(options)` without altering PRNG order, and replace the O(N^2) `out.some(...)` check in `scatterInPoly` with a spatial grid.
   - Decouple `renderer` from mobile mesh reduction so desktop `high` keeps full-detail geometry while coalescing procedural plants, `specimenTrees`, lawn cards (`batchedDetail: true`), and non-lightmapped repeated furniture into `@three.ez/instanced-mesh` (`InstancedMesh2`) with `computeBVH()`.
   - Enable `StaticBatchCuller` + `WallOcclusion` (`cullThroughWalls`) on desktop `high`, enable `GroundBake` (`2048×2048` `HalfFloatType`, `detailRange` `(7, 15)`) on desktop `high`, and enable `ThinTransmission` on desktop while `frameMoving || nav.moving`.
   - Throttle `shadowsDirty` refreshes during background `streamHome` (at most once per `500` ms until settled), and render shadow maps prior to `StaticBatchCuller` so shadow-refresh frames still frustum/occlusion-cull the main camera pass.

### Phase 4: React/DOM/CSS Compositor, 1000 Hz Input, CPU Geometry & Workers
1. **UI, Input & Compositor (`App.tsx`, `BuildBuy.tsx`, `SunPanel.tsx`, `PlanCanvas.tsx`, `EditorPanel.tsx`, `Navigator.ts`, `styles.css`):**
   - Pass `(hour, committed)` in `Engine.events.onHour`; only call root `setState` in `App.tsx` when `committed === true`, memoize `encodeState`, and debounce `history.replaceState` / `localStorage` by `250` ms.
   - Replace the infinite `requestAnimationFrame` loops in `BuildBuy.tsx` (`follow`) and `SunPanel.tsx` (`StudyOverlay`) with `engine.observeSceneOverlay(...)`, fix layout thrashing in `PlanLabels`, and scope `<LayoutGroup>` out of the root `.app` wrapper.
   - Remove `backdrop-filter` from `.plan-label`, add `contain: layout style paint` to floating `.glass` drawers, and toggle a `data-moving` attribute from `Engine` onto `.app` (via DOM dataset, zero React render) that temporarily switches `.glass` panels to a solid/translucent background (`backdrop-filter: none`) during active camera drag on medium/low/Arc GPUs.
   - Coalesce `pointermove` raycasting/hit-testing in `BuildBuy.tsx` and `PlanCanvas.tsx` to 1 per `rAF`, eliminate per-item `Box3`/`Vector3` allocations in `pickFurniture` (`furnitureEditing.ts`), include `vYaw`/`vPitch` in `Navigator.moving`, skip stationary `floorAt`/`updateRoom` in `Navigator.updateWalk`, and suppress mid-drag 3D `rebuildShell` while dragging walls in `EditorPanel.tsx`.
2. **CPU Geometry, Asset Workers & Bundle Splitting (`staging.ts`, `contactShadows.ts`, `Navigator.ts`, `materials.ts`, `models.ts`, `solver.ts`):**
   - In `staging.ts` (`dressSofa` / `dressSurface`), compute bounds/BVH before `topAt` raycasts (or restrict raycasts to seat/top submeshes) instead of running 1,400+ brute-force raycasts per sofa.
   - In `contactShadows.ts`, pre-filter vertices by mesh-local Y before `applyMatrix4` and memoize `supportPatch[]` per `(BufferGeometry, scale)` in a `WeakMap`.
   - In `Navigator.setWorldSlices`, eagerly build BVHs only for `terrain` and `walkables` (relying on `preparePickBounds` for lazy picking BVHs).
   - Dispose `this.materialBalls` in `Engine.clearWorld(true)`, lazy-load `modelCredits.json` and `ExportMenu`, decode/crop textures with `createImageBitmap`, and offload `JsMeshopt` + `FloorSolver` (`furnishRooms`) to Web Workers.

### Verification After Every Phase
Run from `live/`: `npm run typecheck`, `npm test`, `npm run build` && `CUBY_PUBLIC=1 npm run build`.
