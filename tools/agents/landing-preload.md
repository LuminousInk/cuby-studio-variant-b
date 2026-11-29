TASK=landing-preload. Read tools/agents/COMMON.md first and follow it.

## Why
qa-sweep-2 (see tools/agents/qa-sweep-2-report.md, "Landing carousel") fixed swipe stalls on the landing page by
deferring ALL WebGL startup until the user taps Explore. That makes the first Explore wait for the full scene load,
which on a real phone is many seconds. The landing page (live/src/ui/Landing.tsx, App.tsx) should double as the loading
screen, as originally designed: the selected home's 3D scene should be (mostly) ready by the time the user taps.

## Do
1. Preload without hurting the carousel: once the first landing image has decoded and the user has not interacted for
   ~1.2 s, start engine creation and scene preparation for the currently shown home in small slices (idle callbacks /
   scheduler yielding, chunked geometry builds and texture uploads, no long tasks > 50 ms where avoidable), pausing
   while the user is swiping/dragging and resuming afterwards. If the user swipes to another home, prefer to finish the
   shared work (engine, sky, terrain, shared assets) and switch the home-specific part to the new selection.
2. On Explore: if ready, cross-fade straight into the 3D view; if not, keep the landing image with an elegant progress
   indicator (thin line / percentage, white on glass) and continue loading, then cross-fade.
3. Keep phone memory sane (do not build more than one home at a time), keep reduced-motion support, keep all QA fixes.
## Verify
Headed Chromium (tools/view.cjs setup or tools/qa-journey.cjs) on phone low and desktop medium: long-task log during 10
landing swipes (before/after), time from Explore tap to first interactive 3D frame after 0 s, 5 s and 20 s on the
landing (before/after), zero console errors. Tests for the scheduling logic. Report numbers and screenshots.
