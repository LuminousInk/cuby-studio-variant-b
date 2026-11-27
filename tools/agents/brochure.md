TASK=brochure. Read /home/user/cuby-src/tools/agents/COMMON.md first and follow it (your worktree is the current directory).

Goal: a polished "Brochure (PDF)" export — the kind a luxury home configurator hands a buyer — built with jsPDF
(parallax/jsPDF, MIT; already installed as `jspdf`). Lazy-load it with dynamic import() so the initial bundle doesn't grow.
- Page 1 (landscape A4/Letter): full-bleed hero image of the current home (capture the WebGL canvas after a still frame;
  look for how photo mode / share thumbnails already capture the canvas in src/engine/photo.ts, src/ui/save.ts,
  src/ui/App.tsx — reuse it), home name, tagline, facts (beds, baths, SF, width x depth, stories, extras), and
  "Cuby Studio · Pacific Palisades Collection".
- Page 2: a crisp vector floor plan drawn from the HomeSpec (src/model/spec.ts: levels → corners/walls/rooms/openings):
  walls as thick lines, door swings/openings as gaps, room names + areas (sq ft) centred in each room, north arrow,
  scale bar; one plan per level.
- Page 3: the chosen finishes (design panel state: siding, metal panels, roof, interior palette, etc. — find where the
  UI stores them, src/ui/state.ts) as named colour swatches, plus 2-3 interior stills if a quick capture of walk views is
  feasible (otherwise skip).
- Typography: clean, generous whitespace, black text on white paper for the PDF (the white-on-glass rule is for the app UI).
- Delivery: the app runs in a sandboxed iframe where `<a download>` is inert. Find how src/ui/save.ts already offers files
  (likely the artifact runtime `downloads` capability via `window.claude?.use('downloads')`, with a fallback) and use the
  same path. Add a "Brochure (PDF)" button where sharing/saving lives in the UI, styled like the other glass buttons.
- Test hook: after generating, set `window.__lastBrochure = <Uint8Array of the PDF>` so it can be verified headlessly.
Verify: tsc, build, then view.cjs with --actions that click your button, wait, and eval
`btoa(String.fromCharCode(...window.__lastBrochure.slice(0, 200000)))`-style extraction is too big — instead eval
`window.__lastBrochure.length` and write a tiny extra step in your own scratch script (not in the repo) using Playwright to
save the bytes to /tmp/cuby-shots/brochure.pdf; then `pdftoppm -r 60 -png /tmp/cuby-shots/brochure.pdf /tmp/cuby-shots/brochure`
and look at the pages. Fix layout until it looks professionally typeset.
