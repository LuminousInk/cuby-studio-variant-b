TASK=sims-buildbuy. Read tools/agents/COMMON.md first and follow it.

## Goal
The owner wants designing a home here to "really feel like building a home in Sims 4". Exterior styling already works
like Sims (Design tab: primary/secondary style, roof, trim, accent with material balls). What is missing is the core
Sims loop of placing and arranging furniture DIRECTLY IN THE 3D VIEW, with the house cut away so you can see in.
Today furniture can only be placed in the 2D plan editor (live/src/editor/: EditorPanel.tsx, PlanCanvas.tsx,
FurnitureCatalog.tsx with a rendered thumbnail atlas, furnitureEditing.ts, furnitureBounds.ts; undo history in the
editor). Reuse that model/history; build the 3D experience on top. No new npm packages (motion, konva, three-mesh-bvh
are installed). Keep the white-on-liquid-glass UI (live/src/ui/styles.css, configurator.css).

## Features (in priority order)
1. Wall views like Sims: in the 3D dollhouse/aerial and orbit views add a 3-state control "Walls up / Cutaway /
   Walls down". Cutaway hides or lowers (to ~0.9 m knee walls with a clean cap) the walls between the camera and the
   room centre, updating smoothly as the camera orbits; walls down lowers all interior and exterior walls; roof hidden
   in both. Must work for single and two-level homes (Aspen has a lower level: add a level switcher when cut away).
2. Buy mode in 3D: a bottom catalog tray (phone: swipe-up sheet) with the existing thumbnail atlas, grouped by room
   type, with search. Drag an item from the tray (or tap item, then tap floor on touch) into the 3D scene: a ghost
   follows the pointer by raycasting floors (BVH), snaps to a 0.25 m grid (hold Alt / toggle to free-place), snaps
   its back to the nearest wall within 0.4 m and auto-rotates to face into the room, shows a footprint outline that is
   green when valid and red when colliding with walls, other furniture, or door swings/window sill heights (reuse
   furnitureBounds / layout lint rules). Drop to place.
3. Selection in 3D: tap/click any furniture piece to select it (outline highlight, no full-screen post pass on low
   tier — use a cheap back-face/inflated outline mesh or edges). A small floating glass toolbar next to it: rotate
   left/right 45° (also R key / two-finger twist on touch), move (drag along floor with the same snapping), duplicate,
   delete, and a row of finish swatches (the item's existing finish variants: fabric/wood/metal) to recolour just that
   piece. Everything goes through the existing editor history (undo/redo buttons + Ctrl-Z / Ctrl-Shift-Z) and persists
   in saved designs / share links exactly like 2D edits.
4. Feel: springy motion when items drop in (motion library or simple critically damped springs), subtle synthesized
   WebAudio UI clicks for pick-up/drop/rotate/delete (generated in code, no audio files; start only after a user
   gesture; mute toggle remembered in localStorage with try/catch), camera stays put while dragging.
5. Lighting: after edits the baked lightmap signature no longer matches; make sure the fallback to live lighting is
   seamless (no flash, no black frames) and re-enables if the edit is undone back to the baked state.

## Constraints
- Phone first: placement and selection must work with touch (one finger drags item, two fingers orbit/zoom/twist).
  Low/medium tiers: draw calls/triangles within +5% while idle; the ghost/outline adds at most a few draws.
- LA Rebuild has five swappable interior styles (live/src/model/homes/laRebuildStyles.ts). Decide and implement sane
  behaviour: user edits apply on top of the active style, and switching style asks (in-UI glass confirm, not
  window.confirm) whether to keep or discard custom furniture edits.
- Do not break: 2D plan editor, Sweet Home 3D import/export (editor/sweetHome*.ts), photo mode, brochure, tours.

## Verify and report
Screenshot sequences (desktop 1600x1000 high and phone low) via tools/view.cjs --actions: cutaway on Woodland Modern
and Aspen (both levels); dragging a sofa from the tray into the great room (ghost green, then red over a doorway);
selected item with toolbar and swatches; after recolour; undo restoring it. Tests for snapping/rotation/collision
math and history integration. Report fps/calls/triangles before/after, tests run, goldens regenerated, screenshots.
