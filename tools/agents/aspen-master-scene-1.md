TASK=aspen-master-scene-1. Read tools/agents/COMMON.md first. Full spec: the owner's master prompt (summarised below; it wins on any detail not listed here).

## Goal
Build the **clean 3D scene and render harness** for the Aspen model-home master video: a generic public Aspen house on a Palisades-style coastal bluff lot with an ocean view. This task produces the scene foundation, the analytic camera and a resumable frame renderer. The construction choreography (piles, frame, panels), the interior flythrough and QA are separate tasks that build on this one. Do not do their work.

## Inputs (repo)
- `live/src/model/homes/aspen.ts`: the Aspen HomeSpec. It is the source of truth for the house. There is NO Aspen .glb in the repo; build geometry from the spec with the existing builder (`live/src/builder/`) and furnishing code, not from a file.
- `live/src/landscape/palisadesDem.ts` + `live/public/assets/terrain/palisades-dem.{json,bin}`: the PUBLIC Palisades DEM (USGS 3DEP-derived). Use it for the bluff terrain.
- `live/src/landscape/terrain.ts`, `ocean.ts`, `vegetation.ts`: terrain, ocean and plants.
- Units metres, +Y up. House centre about (0.1, 0, 3.6). Street centreline z = -25 (street on -Z side). Garage doors face -Z. Deck, great-room sliders and ocean face +Z. Driveway x 3.5 to 14.
- **Forbidden:** `live/private-assets`, `docs-private`, `la-rebuild-parcel.bin`, anything named laRebuild*/privateParcel*. Never read or use them. The render is generic Aspen only.

## Deliverables (all under the paths shown)
1. `tools/aspen-master/scene.mjs`: builds the scene for a given frame time `t` (seconds) and returns the scene objects. Terrain from the public Palisades DEM, shaped into a coastal bluff lot (flat building pad, graded front yard, slope falling toward the ocean on +Z). Ocean plane on the +Z side, visible from the start camera. Dry coastal-scrub tan and sage terrain, one colour family. Vegetation placed with a FIXED seed, never culled by camera angle, and never on the camera path. Finished house = Aspen spec geometry with Coastal Modern finishes. Golden-hour lighting fixed for the whole clip (warm low sun, elevation 8 to 12 degrees, azimuth over the ocean side, warm key + cool sky fill, ACES tone mapping, sRGB). No fog, no haze, no bloom, no DOF, no motion blur, no grain.
2. `tools/aspen-master/camera.mjs`: analytic camera. Centre C=(0.1,0,3.6), radius R=38, height y=7.6, look-at (0.1,2.0,3.6), FOV 45.7 degrees. theta(t)=theta0 + 360deg*(t/26), LINEAR in time, theta0=180deg (start on the +Z ocean side). Position = (C.x + R sin(theta), 7.6, C.z - R cos(theta)). NO easing, NO keyframes. Export `cameraAt(t)` plus a generator `tools/aspen-master/cam_path.mjs` that writes `$RENDERS/aspen-master/cam_path.json` (position, target, fov for all 780 frames at 30 fps) and asserts angular speed = 13.846 deg/s within 0.01 deg/s and that the second difference of position is constant (circle). Exit non-zero if not.
3. `tools/aspen-master/render.mjs`: resumable frame renderer. Launch Playwright chromium with `executablePath:'/opt/pw-browsers/chromium'` (or `chromium.launch()` if that works), args `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --no-sandbox`. Serve the scene with a tiny in-process static server and render frame by frame. Args: `--frames a-b`, `--width`, `--height`, `--fps 30`, `--out $RENDERS/aspen-master/frames`. Write each frame as JPEG q95 `NNNN.jpg`. SKIP frames that already exist (restart-safe). Log per-frame render time to `$RENDERS/aspen-master/timing.jsonl`. Set `$RENDERS=/home/user/renders` (create it). It must run detached with setsid/nohup, so use a `--background` option that writes a pid file.
4. Smoke test FIRST: render frames 0, 390 and 779 at 1280x720 into `$RENDERS/aspen-master/smoke/`. Then measure per-frame time at 2560x1440 for 3 frames. Record the numbers in `tools/aspen-master/TIMING.md` (commit this file; keep the images outside git). If 2560x1440 takes more than about 12 s/frame, say so and set the default to 1920x1080.
5. Look at the three smoke frames yourself (Read the JPEGs). The ocean must be visible at least on the +Z deck side, the house must read as a finished two-level house with real architecture, the front yard must be clean, and nothing may be floating or intersecting. Fix the scene until it does, or report the exact problem.
6. `tools/aspen-master/README.md`: how to run the scene, the camera check, smoke render and the detached full render command.

## Rules
- Do NOT edit `live/src/` app behaviour (new code goes in `tools/aspen-master/`). Read-only use of the builder/landscape modules is fine. If the builder cannot run headless outside the app, write a thin adapter in `tools/aspen-master/` and say so.
- Do NOT commit anything under `$RENDERS` or any PNG/JPEG/MP4. Keep `.gitignore` entries for `tools/aspen-master/out/` if you create it.
- No deploy, no push, no network at runtime, no credits or cloud services.
- Roof: the master prompt wants one 8-degree monoslope roof. `aspen.ts` may describe a different roof (the earlier notes mention flat shed roofs). Build the house AS SPECIFIED IN aspen.ts. Do NOT silently change the house. Write the difference to `tools/aspen-master/CONFLICTS.md` for the owner.

## Acceptance
Camera check passes; smoke frames exist at 1280x720 with a 2560x1440 timing; TIMING.md and CONFLICTS.md written; README complete; you have viewed the smoke frames and reported what you saw. Final report: renderer, per-frame times, what passed, what failed, the conflicts.
