TASK=configurator-ux-1. Read tools/agents/COMMON.md and docs/references/shapespark-and-arcware.md first. Run AFTER shapespark-parity-1 has merged
(it adds hotspots, rooms/views, material picker, options, view modes and share; reuse all of it, do not duplicate).

## What the owner showed us
Two screenshots of the Arcware "Interactive House Configurator" (docs/references/arcware/house-configurator-1.jpg and -2.jpg, owner's own
screenshots of a third-party Unreal Engine stream, internal reference only). The owner said: "It looks very good, I want this."
Observed, interaction and layout (copy the PATTERNS, draw our own icons and our own wording):
- A full-bleed 3D view with almost no chrome. Everything is icon-only.
- RIGHT EDGE, vertically centred, a stacked rail of five square icon buttons (navy glass squares, white line icons): Exterior (house),
  Inside (person), Customize (magic wand), Rooms (star), Share (share arrow). Hover or focus shows a text tooltip to the LEFT of the rail
  ("INSIDE", "ROOMS"). The active tool is highlighted.
- LEFT EDGE, a thin VERTICAL time-of-day slider: a moon glyph at the top, a sunrise glyph at the bottom, a round handle with a grip, and the
  clock time under the handle ("9:30").
- Floating circular white hotspot bubbles in the scene with one glyph each (a tree for the garden, fork and knife plus bed for the kitchen and
  living area); tapping one flies the camera to that area.
- A compact cluster of gesture hints bottom-right (rotate, zoom, pan, two-finger) that fades after first use, and two corner buttons: an exit
  arrow top-right and a close X bottom-right.
Observed, look (this is Unreal Engine 5 streamed from a GPU, so we match it by baked lighting, not by streaming): soft long sun patches on
floors, glossy leather and linen, warm wood and concrete, animated fireplace flame, TV with a dark reflective screen, leaning framed art, a rug,
sun-lit forest and water through full-height glass.

## Build
1. SHOWCASE UI. A new minimal "Showcase" layout (default for embed=1, Present mode and `?ui=showcase`; the current full UI stays for everyone
   else): the right icon rail, the vertical time slider on the left with moon and sunrise glyphs and a live clock, circular category hotspot
   bubbles (tree outdoors, bed, bath, kitchen, living, dining, terrace, garage; reuse the hotspot system from shapespark-parity-1), the
   gesture-hint cluster that fades after the first interaction, and exit/close controls. Rail actions: Exterior (orbit the outside), Inside
   (walk view in the main room), Customize (opens the options and material picker panels), Rooms (room list with fly-to), Share (the share panel).
   Style: keep our white-on-liquid-glass look with square glass buttons and white line icons; 44 px targets; works on the phone in portrait and
   landscape; respects prefers-reduced-motion; fully keyboard accessible with aria-labels and tooltips.
2. INTERIOR LIFE. For every public home that has a fireplace, a TV or art in the spec, add: an animated fire (cheap shader card plus a flickering
   warm point light, off when the view is outdoors or the tab is hidden), a dark glossy TV screen with a soft reflection, and leaning framed art
   on the floor where the spec places art. Add nothing that costs draw calls in views that cannot see it.
3. BAKED GI COVERAGE. List which rooms of each public home are covered by baked lightmaps and which fall back to live light; for the main living
   room of each home produce a Cycles lightmap bake with sun patches through the glass (reuse tools/bake-lightmaps and the LA Rebuild pipeline,
   CPU, nice, at most 3 threads) and show before and after crops. Do not run more than one bake at a time.

## Constraints
- Artifact only: no network, no WASM, no deploys, no pushes. LA Rebuild private data stays out of the public build.
- Frame time and draw calls unchanged outside Showcase mode; Showcase adds only DOM. Artifact files may rise to 350.
- Do not copy Arcware's code or assets, only the interaction pattern.

## Acceptance
- /tmp/cuby-shots/configurator-ux-1/: Showcase UI desktop and phone (portrait and landscape) on two homes, each rail tool open, the time slider at
  morning, noon and dusk, hotspot bubbles, fireplace on and off, bake before and after. Look at every image and judge it against the two
  reference screenshots; say plainly where it still falls short.
- tsc, vitest, build green; tools/qa-journey.cjs and tools/qa/embed-protocol.cjs pass.
