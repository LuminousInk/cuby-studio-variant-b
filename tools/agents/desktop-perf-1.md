TASK=desktop-perf-1. Read tools/agents/COMMON.md first and follow it. TOP PRIORITY: a user-reported blocker.

## Context
The user reports that v38 loads and runs great on their phone (Samsung Galaxy S26), but on DESKTOP Microsoft Edge (Windows,
32 GB RAM, good CPU; GPU unknown, very likely integrated) it "barely loads and runs like dogshit". Do not rewrite in
Rust/WASM: the artifact's CSP blocks WebAssembly and the bottleneck is GPU and loading work, not JS speed.

Diagnosis from the code (verify each point and measure it):
- live/src/engine/quality.ts pickQuality(): any non-touch screen ≥ 600 px gets tier 'high' unconditionally, with no
  GPU check. 'high' means:
  - maxDpr 2, MSAA 4 + SMAA, full-res N8AO
  - shadowSize 4096, probe 128, skyProbe 128
  - grass 70000, forest 1, aerial perspective
  On a 1440p or 4K monitor with Windows scaling 125–200% that is 4–15 MP per frame with every expensive pass, which is
  far above the phone's medium tier (half-res AO, DPR 1.5, 16k grass) that runs fine.
- Engine.ts adaptResolution() only lowers the render scale to 0.75 and never turns effects off, so a slow GPU stays
  slow.
- Engine.ts loop(): requestAnimationFrame renders every frame even when nothing changes (no render-on-demand). The
  renderer uses preserveDrawingBuffer: true, which costs bandwidth on ANGLE/D3D11.
- Loading: per-room probe cube captures, sky/window cube captures, grass/forest generation, atmosphere/cloud setup and
  first-use shader compilation all happen up front. Under ANGLE/D3D11 (Edge/Chrome on Windows) large shaders compile
  slowly; check whether compile stalls dominate.

## Do
1. GPU-aware auto tier. Read WEBGL_debug_renderer_info (UNMASKED_RENDERER_WEBGL) and classify:
   - software (SwiftShader, llvmpipe, "Microsoft Basic Render") → low, with a one-time notice that browser hardware
     acceleration is off (Edge: Settings > System > Use graphics acceleration). Also try failIfMajorPerformanceCaveat.
   - integrated (Intel UHD/Iris/Xe/Arc integrated, AMD "Radeon(TM) Graphics"/Vega APUs, Qualcomm Adreno on Windows,
     Apple base M-series) → a balanced desktop tier, about the phone medium tier at a sane resolution.
   - discrete (NVIDIA GeForce/RTX/Quadro, AMD Radeon RX/Pro, Apple M Pro/Max/Ultra) → high.
   - unknown → balanced.
   Phones keep today's behaviour exactly: they run well. Add a ?gpu=integrated|discrete|software override for QA.
2. Pixel budget instead of a fixed DPR. Cap drawing-buffer megapixels per tier (roughly high ≤ 3.7 MP, balanced ≤ 2.1
   MP, low ≤ 1.2 MP; tune it), derive the DPR from the canvas size, and keep still refinement when idle.
3. A real adaptive governor. Use GPU frame time from EXT_disjoint_timer_query_webgl2 when available, otherwise rAF dt
   with a robust median.
   - Steps, in order: render scale down to 0.6, MSAA 4 → 0 (keep SMAA), AO full → half → off, shadows 4096 → 2048 →
     1024, probe/sky-probe sizes, grass/forest density, then aerial perspective/clouds.
   - Use hysteresis: change rarely and never thrash; batch target reallocation into one hitch. Step back up when there
     is headroom.
   - Targets: 60 fps while moving on a balanced desktop, never below 30.
4. Render on demand. When nothing changes (camera still and settled, still accumulation finished, no animation,
   time-of-day or UI scene change), stop issuing frames and keep the last one, so the GPU sits idle. Resume instantly
   on input or any change. Captures and photo mode still work.
5. Set preserveDrawingBuffer: false. Screenshot and capture paths render, then read back in the same task.
6. Load path: profile time to first frame and time to interactive per tier, bytes downloaded before interactive, and
   main-thread long tasks. Then fix the worst offenders:
   - Use KHR_parallel_shader_compile and renderer.compileAsync behind the loading screen for the first view's
     programs only.
   - Defer probes for rooms not in view, grass/forest generation, clouds/atmosphere extras, the path tracer, and
     editor/catalog chunks to idle after the first interactive frame.
   - Stream heavier assets after that first frame. Keep the first view's visuals identical.
7. Settings: add "Quality: Auto / Performance / Balanced / Quality" with a small FPS and GPU readout in the existing
   white-on-liquid-glass settings UI. Persist the choice in localStorage inside try/catch. Keep ?quality=. Show one
   small toast when Auto lowers quality.
8. Check Windows/ANGLE pitfalls and report what you find and fix:
   - very large unrolled shader loops (clouds/AO), which are slow to compile on D3D11
   - float32 render targets where HalfFloat would do
   - MSAA on float targets
   - redundant full-screen passes on desktop

## Acceptance
- A measured before/after table for LA Rebuild (great-room walk view and exterior hero) and Woodland Modern. Desktop
  1920×1080@1, 2560×1440@1.5 and 3840×2160@1.5, each with ?gpu=integrated and ?gpu=discrete, plus iPhone-13 medium
  and low. Report:
  - drawing-buffer MP
  - number of full-screen passes and render-target MB
  - WebGL programs and total compile ms
  - draw calls and triangles
  - frame ms (software renderer; label it as relative)
  - idle frames issued per second (must be 0 when settled)
  - time to first frame and time to interactive
  - bytes before interactive
  - main-thread long tasks
- An integrated-class desktop at 2560×1440@1.5 must render ≤ 2.2 MP with no full-res AO and no MSAA4, and its
  software frame time must be ≤ the phone-medium tier's.
- A discrete-class desktop must look the same as v38 (pixel-diff the LA great room, Woodland great room and exterior
  hero; small differences explained).
- Phones are unchanged: same tier, draw calls and pixels.
- Look at the desktop frames yourself (integrated and discrete) and include a sheet. Nothing may look broken, blurry
  beyond the expected resolution change, or missing.
- tsc, vitest, production build and headed smoke green. Artifact < 300 files, +0 files if possible. LA lightmaps
  untouched.
