TASK=editor-catalog. Read tools/agents/COMMON.md first and follow it.
Goal: make editing feel like a polished product (Sweet Home 3D / Planner 5D level) on phone and desktop.
1. Furniture catalog: a searchable, categorised catalog (Living, Dining, Bedroom, Office, Kitchen, Bath, Outdoor, Decor)
   with real thumbnails rendered from the actual furniture (procedural + Poly Haven-fitted models) — render them once at
   startup into an offscreen canvas atlas (no new files; respect the artifact file budget) or lazily per category.
2. Drag-and-drop placement from the catalog into both the 2D plan (konva editor in src/editor/) and the 3D view
   (raycast onto floors), with wall snapping (src/furniture/snap.ts), live collision/clearance hints from the layout lint,
   rotate handles, duplicate, delete, undo/redo.
3. Per-piece finishes: tap a placed piece → choose fabric/wood/metal finish from the existing material catalogues.
4. A "Furnish room" button that runs the Holodeck-style solver (src/layout/) on the selected room using the catalog's
   defaults for that room kind, previewing before applying.
White-on-liquid-glass UI, touch-first. Verify with scripted interactions in view.cjs (phone + desktop): open catalog,
place a sofa in the great room via 2D and via 3D, change its finish, furnish an empty bedroom, undo; screenshots and no
console errors; gemini-qa "does the editor feel professional?".
