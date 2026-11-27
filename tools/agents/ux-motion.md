TASK=ux-motion. Read tools/agents/COMMON.md first and follow it.
Goal: the app should feel like a premium product (Apple / Shapespark / luxury car configurator), white-on-liquid-glass.
Lean on: motiondivision/motion (installed `motion`, MIT) for React UI transitions (spring panel slide-ins, chip
selection morphs with layoutId, staggered list reveals, shared-element transition from home card to 3D view);
model-viewer's progressive-poster idea (show a blurred thumbnail poster of the home while 3D loads, crossfade in);
radix/ark-style accessible patterns (focus, keyboard, aria) implemented by hand (no new deps).
Do: loading screen redesign (poster + elegant progress), collection browser as a gallery of rendered home cards
(capture fresh card renders at golden hour for every home with view.cjs and save to public/assets/thumbs),
smooth panel/sheet transitions, view-chip and mode-switch animations, tasteful haptic-style press states, gesture
hints on first visit (drag to orbit, pinch to zoom, tap to walk) that disappear after use, prefers-reduced-motion.
Keep all text/icons white on glass. Verify phone + desktop screenshots of each UI state (and a short frame sequence
for transitions), no console errors; gemini-qa "does this UI feel premium?".
