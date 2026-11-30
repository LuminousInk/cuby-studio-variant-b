TASK=studio-app-hooks-1. Read tools/agents/COMMON.md first and follow it. Also read tools/agents/studio-protocol.md: implement the
APP side of that protocol (the page side is another task, studio-site-1, running in parallel; do not touch site/**).

## Context
The user wants the Studio marketing page to be something visitors can browse (sliders, gallery, floor plans) WHILE the 3D studio
loads in the background, then open it instantly; and a prominent "Start from scratch with a new build" button that drops the
visitor into a blank plan in the editor. desktop-perf-1 just merged (GPU tiers, pixel budget, quality governor, render on demand);
build on it and keep every behaviour of the standalone app unchanged (pixel-identical frames at the same quality on desktop high
and phone).

## Do
1. Parameters `start=new`, `embed=1`, `preload=1` and the postMessage protocol exactly as in studio-protocol.md.
   - Blank build: reuse editor/drawingImport.ts `blankPlan()` and the EditorPanel `beginBlank` flow (live/src/editor). It must
     work on a fresh device with no saved homes, on phone and desktop, in the public CPU-light tiers too. Add the dismissible
     coach mark (3 steps) and make "Save as new home" obvious. The app must not require the in-app Landing screen first.
   - Preload boot: add a paused boot path in Engine/App: run data + assets + scene + shader compile (`compileAsync` /
     KHR_parallel_shader_compile where available) for the starting home, emit monotonic `progress` and then `ready`, then
     stop issuing frames (render-on-demand idle must hold, 0 frames/s). `reveal` resumes with a first frame <= 250 ms; `hide` pauses.
   - Report progress from real work (bytes/assets/chunks resolved, probe + shader counts), not a timer.
   - Embed close button (accessible, 44px target) posting `close`. Esc also closes. Do not break standalone navigation.
   - Safety: ignore messages from other origins/sources; never post data other than the documented messages.
2. A debug page for the page-task to test against: `live/public/dev/embed-test.html` is NOT shipped; instead document the
   protocol test in tools/qa/embed-protocol.cjs (Playwright): loads the built app in an iframe from a tiny host page, asserts
   >= 8 monotonic progress messages, `ready`, 0 frames/s while hidden (read `renderer.info.render.frame` through the iframe's
   `window.engine`), reveal -> frame <= 250 ms, hide -> 0 frames, switch-home, start-new, close. Run it for desktop and an
   iPhone-13 profile.
3. `?start=new` and `?preload=1` must also work in the private client build (the LA Rebuild stays gated at the host level;
   CUBY_PUBLIC=1 build must still stub it out; do not add LA data to public code).
4. Unit tests (vitest) for URL parsing and message validation. Keep tsc, existing suites, build and headed smoke green.

## Acceptance
- tools/qa/embed-protocol.cjs passes on desktop and phone profile; paste the JSON result in your report.
- A screenshot sheet: blank build on desktop and phone (coach mark visible; draw one room; the 3D preview shows it), and the
  embed close button.
- Standalone app unchanged: desktop-high Woodland great room and Aspen hero pixel-identical to main; phone draw calls unchanged.
- Artifact < 300 files, +0 files if possible.
