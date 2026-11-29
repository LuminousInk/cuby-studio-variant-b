TASK=qa-sweep-2. Read tools/agents/COMMON.md first and follow it.

## Why
Many large features merged in the last day, several within an hour of starting: landing page (src/ui/Landing.tsx),
render gallery + deep zoom + 360° photo tours (src/ui/Presentation.tsx, PhotoSphere.tsx, RenderZoom.tsx), Sweet Home
3D import/export (src/editor/sweetHome*.ts), Sims-style 3D build/buy mode with Walls up/Cutaway/Walls down (BuildBuy),
Sims-style exterior style builder (Design tab: primary/secondary style, roof, trim, accent, eyedropper), textured
interior walls, LA Rebuild's five interior styles, Modern Farmhouse home, Cycles lightmaps + lighting parity,
exterior realism, new sky. Nobody has exercised them together as a user would. Find and fix the bugs.

## Do
1. Write a Playwright journey script (headed, software GL, inside the same sandboxed iframe + CSP as tools/view.cjs —
   reuse its setup) that walks a real user path on phone (iPhone 13 emulation, low) and desktop (1600x1000, medium):
   landing (swipe/arrow through all homes, Explore) -> each of the 6 homes: exterior views, walk in, plan, design tab
   (change primary/secondary style, roof, trim, accent, interior wall finish incl. textured ones, LA Rebuild interior
   style), time of day, tour, photo mode render, brochure PDF export, gallery (filter, zoom), 360° tour (hotspot hop,
   Explore in 3D handoff), build/buy (cutaway, place, move, rotate, recolour, undo/redo, delete, keep/discard on LA
   style switch), 2D plan editor edits, save design + share link reload, Sweet Home 3D export then re-import, collection
   browser, back/forward and hash routes. Capture console errors, CSP violations, unhandled rejections, WebGL context
   loss, long tasks, memory growth across 6 home switches (performance.memory / renderer.info), and a screenshot at
   each step.
2. Triage everything: crashes, errors, broken or overlapping UI (especially at phone width, safe areas, landscape
   phone), dead buttons, state that does not persist, visual glitches (z-fighting, flicker, black frames on lightmap
   fallback, popping), text with poor contrast (UI must stay white-on-liquid-glass), slow transitions. Fix them at the
   root. Add regression tests (vitest) for logic bugs.
3. Do NOT redesign features or restyle LA Rebuild interiors (a separate task is changing laRebuildStyles.ts and the LA
   furniture right now — avoid editing those files; if a bug lives there, describe it in your report instead).

## Report
A table of every issue found: where, severity, root cause, fix (or "reported, not fixed" with reason). Before/after
screenshots for visual fixes; console error count before/after for the full journey on phone and desktop; memory after
6 home switches before/after; tests run; goldens regenerated (should be none unless a fix requires it).
