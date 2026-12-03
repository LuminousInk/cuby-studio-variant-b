# Aspen master scene

This harness renders the furnished Aspen home on a generic coastal bluff. It uses the app’s Aspen HomeSpec, house builder, furnishings, vegetation and ocean shader. The site uses the public USGS 3DEP Palisades DEM and the spec’s lot and walk-out terrace grades. It uses the authored exterior finishes with the public Palisades Coastal interior palette. The sun and sky stay fixed, and the ocean surface holds a single wave phase throughout the orbit.

Run the commands from the worktree root with Node.js, the existing `live/node_modules`, Playwright and Chromium. The harness uses the pinned browser at `/opt/pw-browsers/chromium` when available. Vite bundles the browser adapter in memory. The renderer serves the bundle and assets over loopback and blocks browser requests to other origins.

## Camera and smoke render

```sh
export RENDERS=/home/user/renders
node tools/aspen-master/cam_path.mjs
node tools/aspen-master/render.mjs --frames 0,390,779 --width 1280 --height 720 \
  --fps 30 --out "$RENDERS/aspen-master/smoke"
```

Choose a writable `RENDERS` directory if the mount is read-only. This worktree used `/tmp/renders`. The harness creates the output directories.

The camera check writes `$RENDERS/aspen-master/cam_path.json` with the frame index, time, position, target and vertical FOV for every frame. It checks the radius, starting pose, angular speed and the radial and tangential components of the second difference, including across the loop boundary. A failed check exits nonzero.

## Detached render and resume

```sh
node tools/aspen-master/render.mjs --frames 0-779 --fps 30 \
  --out "$RENDERS/aspen-master/frames" --background
tail -f "$RENDERS/aspen-master/frames/render.log"
```

The detached process starts in a new session and writes its PID to `render.pid` in the output directory. Use `--width` and `--height` to override the default resolution shown by `--help`. Frame indices are zero-based and both ends of a range are included. Lists may mix ranges and single indices, for example `--frames 0-5,390,779`.

The renderer writes one quality-95 JPEG per frame and records wall-clock seconds and draw statistics in `$RENDERS/aspen-master/timing.jsonl`. It publishes each complete frame atomically. Re-run the same command to fill gaps after an interruption. Use a fresh output directory after changing scene content or resolution, since existing JPEGs are skipped.

## Scene entry point

The browser harness calls `await buildScene(renderer, t)` from [scene.mjs](scene.mjs). It returns the Three.js scene, Aspen spec, home, furniture, terrain, ocean and vegetation, plus an absolute `setTime(t)` hook for downstream animation. Reuse the returned scene during a frame sequence. [camera.mjs](camera.mjs) exports `cameraAt(t)` and can also be imported directly from Node.js.
