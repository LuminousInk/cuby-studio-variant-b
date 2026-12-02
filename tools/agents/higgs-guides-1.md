TASK=higgs-guides-1. Read tools/agents/COMMON.md for the general rules. This task renders REFERENCE STILLS of the generic **Aspen** demo home for the Higgsfield pipeline. It writes only under `higgs/` and (if needed) small helper scripts under `tools/higgs-guides/`. It does not change live/ app code, site/, tools/stills, tools/panos.
HIGH PRIORITY: the owner will plug Claude into Higgsfield in about 16 hours and wants everything ready.

## Context
The folder `higgs/` (read higgs/README.md, higgs/RUNBOOK.md, higgs/styles.json, higgs/manifest.json) is a static "Aspen studio": a scroll-scrubbed construction video plus furnished stills in 3 styles x 6 rooms. Higgsfield (an AI image/video service) needs a **reference image per shot** so it keeps Aspen's real architecture and camera. You make those references from our own real-time model, which is geometry-correct but not photoreal. Higgsfield re-renders them photoreal.

## Do
1. Write `higgs/scripts/render-guides.mjs` (Node + the repo's Playwright harness, see tools/view.cjs, tools/view-harness.cjs, tools/shot.cjs, tools/stills/render.mjs for how shots are captured; SwiftShader is fine, use the existing public build of live/ (`CUBY_PUBLIC=1 npm run build` output) so nothing private is touched) that renders for the home `aspen`:
   - `higgs/guides/aspen/ext-final.jpg`: exterior hero, 28 mm-equivalent, camera on the garden path looking up at the house from the lower slope, three-quarter view, golden hour, finished landscape and deck. Same camera every time.
   - `higgs/guides/aspen/<station>-<style>.jpg` for stations `great kitchen primary bath office deck` and styles `mountain-modern california-modern modern-farmhouse` (interior package `design-<style>` / the Aspen design package selector in the app; see live/src/furniture/interiorPackages.ts and recipePackages.ts HOME_RECIPES.aspen). 18 files, 1920x1080, JPEG q88.
   - Use the same camera per station for all three styles (identical framing). Camera positions come from the existing Aspen stations: tools/panos/stations.json (great, kitchen, primary/master, bath/mbath, office, deck/deckwalk) and the app's authored views; choose eye height 1.2-1.5 m and a 24 mm-equivalent lens; make sure each frame shows real architecture (windows, ceiling, floor), is not blocked by furniture, and has no UI.
2. Run it. Look at every image yourself (Read the files) and fix framing problems: nothing cut off, no black voids, no clipping through walls, no empty-floor views (tools/qa/empty-view.mjs exists; use its idea), furniture visible and plausible. Iterate until all 19 images are good.
3. Make `higgs/guides/aspen/contact-sheet.jpg` (all 19, labelled) so the owner can glance at it.
4. Add a short `higgs/guides/README.md`: how the guides were made, the camera table (station, position, yaw, pitch, fov) as JSON `higgs/guides/cameras.json`.
5. Do NOT touch anything else in higgs/ except `higgs/guides/**` and `higgs/scripts/render-guides.mjs`.

## Constraints
- Aspen only. No LA Rebuild, no private assets, no client data, no real addresses. Do not read live/private-assets.
- No network at runtime except what the repo already allows for building. No deploys, no pushes.
- `npm run typecheck` and `npm test` must still pass if you touched anything under live/ (you should not need to).

## Acceptance
- 19 JPEGs + contact sheet + cameras.json + render-guides.mjs, re-runnable with `node higgs/scripts/render-guides.mjs` (document the exact command and prerequisites in higgs/guides/README.md).
- Short report with the contact sheet path and anything that looks weak.
