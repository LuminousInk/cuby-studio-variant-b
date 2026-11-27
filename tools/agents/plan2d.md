TASK=plan2d. Read tools/agents/COMMON.md first and follow it.

Goal: a professional 2D floor-plan editor in the spirit of Sweet Home 3D, cvdlab/react-planner (MIT) and
blueprint3d/blueprint3d-modern (MIT), built with konva + react-konva (both MIT, installed), synced live with the 3D view.

1. Read the existing editor (src/editor/: ops, undo/redo, selection, how wall/opening/furniture edits rebuild the 3D
   house) and src/ui/ (where the editor panel lives, plan mode). Reuse the existing edit operations so undo/redo and the
   3D rebuild keep working — the 2D view is a new way to drive the same model (HomeSpec in src/model/spec.ts; normalised
   walls in src/builder/normalize.ts; furniture footprints via the procedural geometry bounds; wall snapping in
   src/furniture/snap.ts).
2. Drawing (architectural plan look): walls with true thickness filled solid (poché), openings cut into walls with door
   swing arcs and window sill lines, room fills with room name + area (sq ft) centred, exterior dimension strings in
   feet-inches along each façade, furniture as top-down footprints (simple outlines + type glyph), stairs, north arrow and
   scale bar. Multi-level homes: level switcher. Styling must match the app: dark translucent "liquid glass" canvas
   panel with white/near-white linework and labels (no black text in the UI).
3. Editing: select + move/rotate furniture (snaps to walls via snap.ts rules, collision hints), drag wall endpoints and
   whole walls (keeps joins), draw new walls (click/tap-to-tap with 15° angle snapping and endpoint/T-junction snapping),
   drag a door/window from a small palette onto a wall (slides along it, respects wall length), delete, undo/redo.
   Touch: one-finger pan when nothing is selected, pinch zoom, tap select, long-press context. Desktop: wheel zoom, drag.
4. Layout: on desktop the editor shows the 2D plan beside the 3D view (split); on phones a toggle switches between 2D
   plan and 3D. Lazy-load konva (dynamic import) when the editor opens so the initial bundle doesn't grow.
5. Tests: unit tests for geometry helpers you add (snapping, dimension text). Keep `src/editor/ops.test.ts` green.

Verify: tsc, vitest for editor + your tests, build, then view.cjs: open the editor (find the button/selector), show the
2D plan for woodland-modern and la-rebuild, perform a scripted furniture drag and a wall endpoint drag via --actions
(eval calling your exposed helpers or synthesising pointer events), screenshot 2D + 3D after each edit, and confirm
the 3D rebuilt. Phone (--phone) and desktop. gemini-qa the plan screenshots asking whether it reads like a professional
architectural floor plan.
