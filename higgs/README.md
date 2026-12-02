# higgs/: Aspen static studio

Pre-rendered, static version of the studio, in the style of the reference video: a **scroll-scrubbed construction video** of the Aspen steel home
(staked lot → steel frame → closed in → clad → final) and a **"Make it yours" viewer** that cycles static furnished stills through
**3 styles** (Mountain Modern, California Modern, Modern Farmhouse) in **6 rooms**, plus optional kitchen cabinet finishes.
The media comes from Higgsfield; everything else (this folder) is ready and runs on placeholders today.

```
higgs/
  styles.json          3 style packs, per-room furniture wording, 6 stations, 5 exterior stages (source of truth for prompts)
  manifest.json        32 assets: prompts, reference images, dependencies, tier, status, cost (generated; statuses persist)
  budget.json          live balance + unit costs (written by `higgs.mjs budget`)
  RUNBOOK.md           the procedure for the Claude session that gets plugged into Higgsfield
  guides/aspen/        reference stills from our own Aspen model (made by the higgs-guides-1 task)
  assets/              images/ (final WebP), videos/, frames/ (hero sequences), placeholders/
  site/                the static site (index.html, studio.css, studio.js; vanilla, no build step)
  dist/                built site (git-ignored)
  scripts/
    build-manifest.mjs regenerate manifest.json from styles.json (keeps statuses)
    higgs.mjs          status | next | start | record | fail | frames | budget | qa
    placeholders.py    stand-in stills + schematic hero sequence so the site runs now
    build-site.mjs     assemble dist/ (real media where done, placeholders elsewhere)
    render-guides.mjs  (by the higgs-guides-1 task) renders the reference stills from the app
```

## Quick start (no Higgsfield needed)
```bash
node higgs/scripts/build-manifest.mjs
python3 higgs/scripts/placeholders.py
node higgs/scripts/build-site.mjs
cd higgs/dist && python3 -m http.server 8100     # open http://localhost:8100
```
The orange "Placeholder" tags disappear as real media replaces the stand-ins.

## Behaviour of the site
- **Hero:** 700 vh of scroll drives a canvas frame sequence (160 desktop frames at 1280 px, 96 mobile at 720 px, WebP). Frames load progressively
  (first, every 8th, then the rest); the nearest loaded frame is drawn, so it is usable immediately. Captions change per construction stage.
- **Rooms:** tabs for the 6 rooms; style chips, arrow buttons, ←/→ keys, swipe, or "Cycle styles" step through the three stills with a crossfade.
  For the kitchen (Mountain Modern) a second row picks cabinet finishes. Neighbouring images are preloaded.
- Accessible (roles, live caption, focus rings, reduced motion), mobile-first, no external requests, no frameworks.

## Test pattern (Playwright)
`/tmp/cuby-shots/higgs/t.cjs` style script: serve `higgs/dist`, scroll `#hero` to 0/30/55/80/100 percent, click chips, screenshot at 1440×900 and 390×844.

## Rules
Generic Aspen only: no LA Rebuild or client material anywhere in this folder, and nothing else is ever uploaded to Higgsfield. `node higgs/scripts/higgs.mjs qa` enforces it.
