# Cuby Studio site <-> app protocol (shared by studio-site-1 and studio-app-hooks-1)

The marketing page lives at /studio/ (static, site/demo/public/studio). The 3D app lives at /studio/app/ (public build) and
/studio/private/ (gated client build). Both are same-origin, so the page can host the app in an iframe.

## URL parameters the app understands
- `?home=<id>`  start in that home (existing behaviour). `?view=<id>` a view station (existing).
- `?start=new`  skip the in-app landing screen and open the **Editor on a blank plan** (a new, empty build: grid, lot, no
  rooms), with the Design drawer open on the Layout tab and a dismissible 3-step coach mark: 1 draw walls, 2 add rooms and
  doors/windows, 3 choose finishes and furnish. The result can be saved on the device ("My homes"). Works on phone and desktop.
- `?embed=1`    the app runs inside the marketing page: no in-app landing screen, a small "Back to Cuby Studio" close button that
  posts `{source:'cuby-studio',type:'close'}` to the parent, and no browser-history side effects other than hash updates.
- `?preload=1`  (implies embed) boot hidden: load data, textures, models, build the scene and compile shaders for the starting
  home, but issue NO render frames after the first compile (the page is behind other content), and stay paused until revealed.

## Messages (window.postMessage, same origin, always check `event.origin === location.origin` and `event.source`)
App -> parent (all carry `source:'cuby-studio'`):
- `{type:'progress', phase:'data'|'assets'|'scene'|'shaders', pct:0-100}`  monotonic overall `pct`; at least 8 updates.
- `{type:'ready', home}`  everything for the first frame is resident; the engine is idle (0 frames/s while hidden).
- `{type:'close'}`        user pressed the in-app close button (embed mode).
- `{type:'error', message}` boot failed; the page falls back to opening `app/` in the same tab.
Parent -> app (all carry `source:'cuby-site'`):
- `{type:'reveal'}`  resume rendering and become interactive; the first visible frame must appear within 250 ms when ready.
- `{type:'hide'}`    pause rendering (0 frames/s) but keep all state and GPU resources.
- `{type:'switch-home', home}`  change home (cheap if its data is already cached).
- `{type:'start-new'}`  same as `?start=new` on the live app.

## Page behaviour (studio-site-1)
- On `load` + idle, if the device qualifies (`!navigator.connection?.saveData`, effectiveType not 2g/3g, `deviceMemory` >= 4
  or unknown, `hardwareConcurrency` >= 4 or unknown, page visible, no `?nopreload`), create ONE hidden iframe
  `app/?embed=1&preload=1&home=<default>`. Otherwise only prefetch the main chunks with `<link rel=prefetch>` and navigate on click.
- Show the progress ("Loading the studio 62%" -> "Studio ready") in the header/hero. The hero buttons work at any time:
  if ready -> reveal instantly (fixed full-viewport iframe, `#studio` hash, Esc/Back/close returns to the page and sends `hide`);
  if still loading -> show the progress overlay over the page, then reveal automatically.
- Visitors can scroll, drag the sliders and open the gallery the whole time; the preload must not cause scroll jank
  (use `requestIdleCallback`, `fetchPriority=low` for prefetches, and keep the iframe `display:none`-equivalent via
  `visibility:hidden;position:fixed;inset:0;pointer-events:none`).
- Home cards, "Customize" cards and "Start from scratch" use `switch-home` / `start-new` when the app is ready, otherwise link to
  `app/?home=<id>` / `app/?start=new`.
