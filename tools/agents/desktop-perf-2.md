TASK=desktop-perf-2. Read tools/agents/COMMON.md first and follow it. Follow-up to desktop-perf-1 (GPU tiers, pixel budget, governor, render on demand are already in).

## Why
The owner's desktop Edge (32 GB RAM, good CPU, GPU class unknown, probably an integrated or mid-range GPU) still feels slow while the phone is fine.
Three independent reviews (GPT, Gemini, DeepSeek; reports in the session scratchpad perf-consult/) plus our own probes agree:
- A Rust/WASM rewrite would NOT help: the frame is GPU fill/shader bound, JS submit is ~9 ms. WASM cannot ship in the artifact (CSP) anyway.
- Removing time of day buys little in steady state (0-10 percent). The slider only costs on drag (shadow refresh +14 percent of a frame per step)
  and ~0.4 frame for the sky IBL recapture after release. Do not remove the time slider.
- MEASURED (tools/qa/perf-layers.cjs, perf-ground.cjs, perf-stages.cjs, software GL, so read as RATIOS; integrated tier, aspen exterior, 1280x720):
  * scene render is 67 percent of the frame, the post stack (AO, aerial, SMAA, bloom, tonemap) 33 percent;
  * time is 85 percent per-pixel (render at 0.25 pixel count = 36 percent of the time), so we are fill bound;
  * ONE mesh, the 50k-triangle `terrain` with the custom ground material (live/src/landscape/groundMaterial.ts), is 79 percent of scene render time
    in the exterior view. Replacing its material with a flat MeshStandardMaterial cuts scene time from 1739 to 567 ms (3x); the house is 4 percent.
    The shader does about 20 textureGrad fetches per pixel (anti-tile double samples, triplanar rock, detail layers, drainage, normal map, mask)
    plus 9-tap PCF and aerial. All of it is static: the ground does not change with the camera.
  * MSAA x4 costs +43 percent (already 0 on integrated), a shadow refresh +14 percent, aerial perspective and AO each 0-9 percent, sky dome 0-4 percent.
- Interior walk views are dominated by furniture/shell/probe work, not terrain.

## Do (in this order; measure before and after each with tools/qa/perf-*.cjs from live/ and keep a table)
1. GROUND SHADER. Cut per-pixel cost of the terrain material by at least 60 percent on the medium and low tiers without a visible change:
   a. Distance-gate the expensive layers with a cheap branch on view distance (detail/triplanar rock/gravel/drainage/normal-map only within
      the near ring, e.g. < 18-30 m, smooth fade), uniform branch so it is cheap on every GPU.
   b. Preferably also bake the static far-field ground (albedo+roughness, optionally normal) into a render target once per home load
      (and after site edits) and sample it once beyond the near ring; keep the full shader only for the ring around the camera/house.
   c. Keep the high tier visually identical to today within the near ring. Add a unit test that the near-ring result equals the old shader
      (render a 256x256 patch both ways with the software GL harness and assert mean abs diff < 2/255) and a screenshot A/B (hero view of
      aspen, woodland-modern and la-rebuild private build) with the pixel diff metric reported.
   d. Report textureGrad/texture fetch counts before and after.
2. SLIDER AND CAPTURES. Coalesce slider input to at most one applyHour per animation frame; while scrubbing skip the sun shadow refresh except
   every 3rd step (or a half-res shadow map) and defer the sky IBL recapture and probe invalidation until release (keep the previous probe
   usable and avoid a visible pop: cross-fade). Report the per-step cost before and after.
3. SHADOW SAMPLING. Reduce PCF taps on moving medium and low frames (9 to 4-5; the 25-tap LA case to 9) and keep the wide filter for still
   refinement. Check for shimmer in a 20-frame camera drag capture.
4. MOVING-FRAME BUDGET. For integrated/unknown GPUs start at about 1.0-1.2 MP while moving (still refinement stays 2.1 MP) and let the
   governor step up when it measures headroom (it currently only steps down). Make sure Performance/Balanced/Quality modes still behave.
5. POST STACK on medium: bloom 4 mips to 2 while moving, cheaper bloom threshold pass, check SMAA High versus Medium preset, N8AO
   Performance preset while moving and Low when still. Keep AgX and grading unchanged. Show before/after crops.
6. FOLIAGE AND LAWN. Projected-size LOD for lawn clumps and tree cards on medium (alpha-to-coverage off at distance, thinner far ring), keep the
   look at hero distance. Report overdraw/triangle counts.
7. LOAD. Reveal the embed after the first usable view; stream unseen planting, full-resolution texture refinements and optional captures
   afterwards (track full settlement separately, message `ready` unchanged for the site protocol). Move JS-only decode work (lightmap inflate,
   atlas repack, texture pack splitting) into a worker when the host allows it (blob worker with a main-thread fallback; no WASM). Report
   cold-load milestones (opening-programs, first usable frame, scene-settled) before and after.
8. DIAGNOSTICS FOR THE OWNER. We cannot measure a real GPU here but the owner can. Add `?perf=1` (also a "Performance report" button at the
   bottom of the Design drawer) that shows a small panel: GPU renderer string (WEBGL_debug_renderer_info), class, tier, governor step, drawing
   buffer MP, frame ms p50/p95 over the last 120 frames, GPU ms per stage from EXT_disjoint_timer_query_webgl2 when available (scene, AO, post,
   shadow refresh, sky capture), draw calls and triangles, and a "Copy report" button that puts a plain-text block on the clipboard (no
   identifiers, no client data). If the renderer string says software (SwiftShader, llvmpipe, Microsoft Basic Render Driver) show a one-time
   friendly notice: "Your browser is using software graphics. Turn on hardware acceleration in Edge settings (edge://settings/system) and, on
   laptops with two GPUs, set Edge to the high-performance GPU in Windows Graphics settings." (verify whether this already exists; do not duplicate).

## Constraints
- Do not remove time of day, shadows, AO or aerial perspective; this is about cost, not features. Photoreal look must be preserved:
  LA Rebuild is a real client project (private build only; public build still excludes it).
- Phone unchanged or better (same draw calls, same look); the artifact stays under 300 files; no WASM; no network access at runtime.
- Do not touch tools/stills or the site (another task owns them).

## Acceptance
- /tmp/cuby-shots/desktop-perf-2/report.md with the before/after table for each step from the three probes, screenshots for the A/B pairs
  (look at every image), the diff metrics, the cold-load milestones, and the fetch counts. Target: exterior scene-only time on the integrated
  tier at least 2x faster in the probe (ratio), no visible difference at hero views, slider-drag step cost halved.
- tsc, vitest, build green; the existing QA scripts (tools/qa-journey.cjs, tools/qa/embed-protocol.cjs) pass; goldens only rebaselined if the
  change is intentional and you say so.
