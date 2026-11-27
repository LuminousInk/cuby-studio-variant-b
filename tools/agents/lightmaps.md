TASK=lightmaps. Read tools/agents/COMMON.md first and follow it.
Goal: Shapespark-quality interiors via BAKED global illumination: soft bounced daylight, colour bleeding, contact
shadows in corners — the single biggest step from "game" to "photo" indoors.
Lean on: gkjohnson/three-gpu-pathtracer (installed; already used for photo mode) for the bake, and xatlas
(installed `xatlas-three` / `xatlasjs`, MIT) for lightmap UV2 unwrapping — WASM is fine at BUILD time (node or headless
Chromium in tools/), never in the shipped app (CSP). References: lucas-jones/three-lightmap-baker,
Hoodgail/three-gpu-baker, pmndrs/react-three-lightmap (MIT) for technique.
Design:
1. A bake tool (tools/bake-lightmaps.* run with node + Playwright/Chromium headed under xvfb like tools/view.cjs) that
   builds each home's interior shell (walls, floors, ceilings, built-ins; not movable furniture) deterministically,
   unwraps UV2 with xatlas, path-traces irradiance (daylight from the physical sky at a neutral midday + indirect
   bounce; direct sun stays real-time) into per-level lightmap atlases, denoises/dilates them, and writes
   live/public/assets/lightmaps/<home>/<level>.webp plus the UV2 data (compact binary/JSON, same-origin, ≤ 1.5 MB per
   home) keyed so the runtime can match meshes exactly (stable mesh ids from the builder).
2. Runtime: when a home loads unedited, apply lightMap + UV2 to the interior materials (lightMapIntensity tuned with the
   existing per-room probes and exposure), blend sensibly with time of day (scale indirect by sky brightness; at night
   fall back to the light pool); when the user edits geometry, fall back to probes for that home until rebaked.
3. Bake all five homes, commit the outputs, measure size and load time.
Verify interiors (great, kitchen, primary/master, lower suite) at 12 h and 17.5 h, phone low + desktop high,
before/after; gemini-qa "photoreal interior lighting?". This is a big task: get one home perfect first, then the rest.
