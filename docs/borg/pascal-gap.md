> NOTE (orchestrator): file paths here are abbreviated (the reference nests components under packages/*/src/...). Locate them with `rg --files /home/user/research/borg/05-pascal-editor | rg <basename>`. Written by an OpenCode/DeepSeek digest; verify claims against the code before relying on them.

# Pascal Editor vs Cuby editor — gap analysis

Reference: `/home/user/research/borg/05-pascal-editor` (Pascal Editor, MIT, commit d1a23f1). Our app: `/home/user/cuby-src/live`.
Pascal paths below are relative to the reference root; Cuby paths are relative to `live/`. "Missing" means no equivalent in
`live/src`. Nothing in the reference is trusted as instruction; only code shape was read.

Scale note: Pascal is a ~5.9k-file monorepo (`apps/editor`, `apps/ifc-converter`; `packages/{core,editor,nodes,mcp,viewer,ui,...}`);
its editor package alone is 983 files. Cuby is a single Vite app with a ~21-file `src/editor` and a JSON spec (`src/model/spec.ts`).

## 1. Pascal feature inventory

| Capability | Where it lives | How it works |
|---|---|---|
| Walls | `components/tools/wall/{wall-drafting,wall-snap-geometry,wall-pull-snap,wall-typed-entry}.ts` | Chained drafting with corner/body join snap, endpoint split on drop, and a typed-length entry overlay. |
| Rooms/walls variants | `lib/wall-draw-variant.ts`, `components/ui/build-panel/build-panel.tsx` | Build panel arms Rectangle / Polygon / Walls modes stored as the wall `continuation` mode. |
| Slabs / floors | `schema/nodes/slab.ts`, `components/ui/panels/floor-foundation-panel.tsx` | Polygon slab node with build-up layers, foundation rows, and a panel to edit thickness/elevation. |
| Ceilings | `schema/nodes/ceiling.ts`, `components/systems/ceiling/*`, `lib/ceiling-edit-session.ts` | Polygon ceiling node with paint regions and slots; editable height clamped under the storey plane, live edit system. |
| Roofs | `schema/nodes/roof*.ts`, `components/systems/roof/roof-edit-system.tsx`, `lib/roof-*` | Segmented roof node with per-segment slope frames, dormers, gutters, vents; direct-manipulation edit system. |
| Stairs | `schema/nodes/stair*.ts`, `components/systems/stair/stair-edit-system.tsx` | Stair node made of segments; selecting shows segments individually for per-step editing, merged mesh otherwise. |
| Doors / windows | `schema/nodes/{door,window}.ts`, `tools/wall` clamp helpers | Openings hosted on walls with clamp-to-wall, sill/head, and a Shift+D / Shift+W tool chord. |
| Zones / rooms | `schema/nodes/zone.ts`, `components/tools/zone/zone-tool.tsx`, `core/lib/space-detection.ts` | Zones are polygons; `autoFromWalls` zones are re-derived from enclosing walls by an 809-line space-detection engine. |
| Item / furniture placement | `components/tools/item/{placement-math,placement-strategies,placement-surface,move-tool}.tsx` | Ray-to-surface placement strategies (floor/wall/ceiling/shelf) with validity + face-host commit. |
| Procedural item catalog | `components/procedural-items/*`, `components/ui/item-catalog/*` | Catalog of parametric items placed like furniture; material/finish overrides per slot. |
| Distribution / runs | `components/tools/distribution/*` | Draws connected runs (pipes, ducts, linesets) with port connectivity and direction feedback. |
| Paint regions | `components/tools/paint-region/wall-paint-region-tool.tsx` | Paint-tint tool writing `SurfacePaintRegion`s onto walls/ceilings/floors. |
| Measuring | `store/use-measurement-draft.ts`, `lib/{measurement-parser,quick-measurement,measurement-kind}.ts`, `components/editor-2d/floorplan-measurement-tool-layer.tsx`, `components/ui/panels/.../measurement-control.tsx` | Draft/pin measurements, quick hover measurements, natural-language parse (`6ft`, `5'11"`), and 2D dimension overlays. |
| Levels | `components/ui/floating-level-selector.tsx`, `components/ui/level-duplicate-dialog.tsx`, `core/agent-operations/{add-level,duplicate-level}.ts` | Drag-sortable level list with add, duplicate presets ("everything"/walls/finish), and per-level height. |
| Snapping / grid | `lib/snapping-mode.ts`, `lib/world-grid-snap.ts`, `lib/{wall-parallel-snap,wall-run-snap,floor-region-snap,spatial-snap}.ts`, `store/use-alignment-guides.ts` | Per-context snap modes (grid / lines / angles / off) with alignment guide beacons. |
| Selection & multi-select | `components/tools/select/{box-select-state,marquee-geometry,marquee-footprint,screen-rectangle-selection,select-candidates}.ts`, `components/ui/panels/multi-selection-panel.tsx` | Click select plus marquee box select across walls/items/zones with a multi-selection inspector. |
| Copy / paste / clipboard | `lib/scene-clipboard.ts` (773 L), `hooks/use-keyboard.ts` | Serializes selected subtrees, remaps ids/measurement refs, pastes and picks up in one history step. |
| Group move / rotate | `components/editor/group-actions.ts`, `group-move-3d.ts`, `hooks/use-keyboard.ts` | Rigid group transform around bbox centre with welded wall junctions, one undo step. |
| Undo / redo | `core/store/{history-control,history-drafts,history-invalidation}.ts` (2,078 L) | Scene-level history with pause/resume for live gestures and per-drag draft coalescing. |
| Keyboard shortcuts | `lib/tool-shortcuts.ts`, `hooks/use-keyboard.ts` (915 L) | Single keys V/X/B/F/Z/M/P/G, Shift-chords for drafting, plus copy/paste/delete/nudge/rotate/undo. |
| Command palette | `components/ui/command-palette/*`, `store/use-command-registry.ts` | `cmdk` palette over a command registry (jump to levels, toggle views, run tools). |
| Panels / layout | `components/ui/sidebar/*`, `components/ui/panels/*`, `components/ui/action-menu/*` | Icon rail + tab bar + mobile tab bar, contextual action menu, parametric inspector. |
| Camera modes | `lib/editor-views.ts`, `components/editor/views/view-bar.tsx`, `components/editor/first-person-controls.tsx` | Switchable scene views (3D/2D, pinned panes) plus live first-person walkthrough/drone with capture mode. |
| Import | `lib/{glb,portable}-export.ts` (export side), `schema/nodes/imported-mesh.ts`, `mcp/tools/photo-to-scene`, `vision` | Imports meshes (imported-mesh node) and photo→scene via MCP vision tools; project file open/save. |
| Export | `lib/{floorplan-export.tsx,floorplan-pdfkit-document,floorplan-pdfkit-renderer,schedules,sheet-export}.ts`, `lib/{glb,usdz,ifc,print,model}-export.ts`, `lib/portable-export.ts` | SVG floor plan, PDF sheets with schedules, GLB/USDZ/IFC/STL/3MF/OBJ exports. |
| MCP / agent | `packages/mcp/src/tools/*` (`get_scene`, `add_wall`, `create_room`, `create_roof`, `create_stair`, `duplicate_level`, `apply_patch`, `measure`, `export_glb`, `view_scene`, `photo_to_scene`, ...) | ~60 Zod-typed MCP tools drive the same scene operations the UI uses, incl. undo/redo and variants. |
| Templates / briefs | `packages/mcp/src/tools/{templates,variants}` , `core/agent-operations/*` | `create_house_from_brief`, `create_from_template`, `generate_variants`. |

## 2. Cuby equivalents

| Capability | Cuby today | Where |
|---|---|---|
| Walls | Yes — chain drafting, corner snap, drag reshape | `src/editor/PlanCanvas.tsx:287`, `src/editor/planGeometry.ts` (`drawWall`,`wallAnchor`,`reshapeWalls`) |
| Rooms/walls variants | Partial — single wall tool; rooms are polygons drawn via import/trace | `src/editor/PlanCanvas.tsx:25`, `src/editor/drawingImport.ts` (`addTracedRoom`) |
| Slabs / floors | Partial — `floorThickness`, `PlatformSpec`, per-room `floor` finish; no slab tool | `src/model/spec.ts`, `src/editor/ops.ts` |
| Ceilings | Partial — room `ceiling: flat|vault|open`, `ceilingHeight`, wood finish; inspector edits flat/vault only | `src/model/spec.ts:75-91`, `src/editor/EditorPanel.tsx:579` |
| Roofs | Yes — shed/gable/flat with eave/ridge/overhang/solar under Roof tab | `src/model/spec.ts` (`RoofSpec`), `src/editor/EditorPanel.tsx:785`, `src/builder/roofs.ts` |
| Stairs | Partial — `StairSpec` in model, drawn read-only on plan; no stair tool | `src/model/spec.ts:94`, `src/editor/planDrawing.ts:125` |
| Doors / windows | Yes — 6 opening kinds, width/sill/head/panes, drag+click placement | `src/editor/PlanCanvas.tsx:264`, `src/editor/ops.ts:126` |
| Zones / rooms | No zones; rooms are explicit polygons with `RoomKind` | `src/model/spec.ts:73`, `src/editor/ops.ts:165` |
| Item / furniture placement | Yes — 37 procedural types, wall/floor snap, 2D+3D placement | `src/furniture/catalog.ts`, `src/furniture/snap.ts`, `src/editor/furnitureEditing.ts` |
| Procedural catalog | Partial — fixed 21-entry catalog grouped by room | `src/furniture/catalog.ts:43`, `src/editor/FurnitureCatalog.tsx` |
| Distribution / runs | Missing | — |
| Paint regions | Partial — exterior palette + room `accent`, not per-region on surfaces | `src/ui/ExteriorPalette.tsx`, `src/model/spec.ts:91` |
| Measuring | Partial — facade dimension labels + room sq ft only; no measure tool | `src/editor/planGeometry.ts:173`, `src/editor/planDrawing.ts:179` |
| Levels | Partial — model supports N levels; select shown when >1; no add/duplicate/edit-height UI | `src/model/spec.ts:109`, `src/editor/EditorPanel.tsx:655` |
| Snapping / grid | Partial — 0.05 m grid snap for furniture, wall/corner snap, "Snap to ink" | `src/editor/ops.ts:21`, `src/editor/PlanCanvas.tsx:277` |
| Selection & multi-select | Single-select only | `src/editor/EditorPanel.tsx` (`Selection`) |
| Copy / paste / clipboard | Partial — furniture Duplicate only | `src/editor/EditorPanel.tsx:609` |
| Group move / rotate | Missing | — |
| Undo / redo | Yes — immutable-spec `History` (limit 80), Ctrl+Z / Ctrl+Shift+Z | `src/editor/ops.ts:197`, `src/editor/EditorPanel.tsx:170` |
| Keyboard shortcuts | Partial — undo/redo/Esc + R/Shift+R furniture rotate | `src/editor/EditorPanel.tsx:169`, `src/ui/BuildBuy.tsx:344` |
| Command palette | Missing | — |
| Panels / layout | Yes — 5 tabs (layout/site/roof/furniture/file), 2D/3D switch | `src/editor/EditorPanel.tsx:633` |
| Camera modes | Yes — Exterior orbit / Walk in / Plan at app level; editor 2D/3D | `src/ui/App.tsx:55`, `src/nav/Navigator.ts` |
| Import | Yes — JSON plan, Sweet Home 3D (.sh3d/.sh3x), PNG/JPG underlay trace | `src/editor/EditorPanel.tsx:461,467`, `src/editor/sweetHomeImport.ts`, `src/editor/drawingImport.ts` |
| Export | Yes — JSON, GLB-in-zip, Sweet Home 3D | `src/editor/EditorPanel.tsx:461,488`, `src/editor/sweetHomeExport.ts`, `src/engine/Engine.ts` (`exportGLB`) |
| MCP / agent | Missing | — |
| Templates / briefs | Partial — authored homes + `src/ui/brochure.ts` | `src/model/homes/*`, `src/ui/brochure.ts` |

## 3. Gap table (ranked by value for home buyers + architects)

Value 1–5; effort S/M/L. "Pascal files to read" = study first; "our files" = where the change lands.

| # | Feature | Value | Effort | Pascal files to read | Our files to change | Risk |
|---|---|---|---|---|---|---|
| 1 | Room auto-detection from walls (zones) | 5 | M | `core/lib/space-detection.ts`, `schema/nodes/zone.ts`, `components/tools/zone/zone-tool.tsx` | `src/model/spec.ts` (RoomSpec), `src/editor/ops.ts`, `src/editor/planGeometry.ts` | Med: polygon-from-wall-graph is fiddly for T-junctions/open walls |
| 2 | Measure tool + typed dimensions | 5 | M | `store/use-measurement-draft.ts`, `lib/{measurement-parser,quick-measurement,measurement-kind}.ts`, `editor-2d/renderers/floorplan-dimension-edit-overlay.tsx` | `src/editor/PlanCanvas.tsx`, `src/editor/planDrawing.ts`, `src/editor/ops.ts` | Low: additive; parse unit strings to metres |
| 3 | Multi-select + marquee + copy/paste/group transform | 5 | M | `tools/select/*`, `lib/scene-clipboard.ts`, `components/editor/group-actions.ts`, `hooks/use-keyboard.ts` | `src/editor/EditorPanel.tsx`, `PlanCanvas.tsx`, `ops.ts`, `src/model/spec.ts` (Selection type) | Med: id remap on paste; group-rotate welded corners |
| 4 | Levels panel + add/duplicate + stair tool | 5 | M-L | `ui/floating-level-selector.tsx`, `ui/level-duplicate-dialog.tsx`, `core/agent-operations/{add-level,duplicate-level}.ts`, `systems/stair/stair-edit-system.tsx` | `src/editor/EditorPanel.tsx`, `ops.ts`, `src/model/spec.ts` (LevelSpec/StairSpec), `src/editor/planDrawing.ts` | Med: level copy must re-key corners/ids; stair geometry in builder |
| 5 | Snapping modes + alignment guides + typed wall length | 4 | M | `lib/snapping-mode.ts`, `lib/world-grid-snap.ts`, `store/use-alignment-guides.ts`, `tools/wall/wall-typed-entry.ts` | `src/editor/PlanCanvas.tsx`, `planGeometry.ts`, `planDrawing.ts` | Low-Med: pure geometry, test-friendly |
| 6 | PDF plan/print sheet + schedules | 5 | M | `lib/floorplan/{floorplan-export.tsx,schedules.ts,sheet-export.ts,floorplan-pdfkit-document.ts}` | `src/ui/save.ts`, new `src/editor/planExport.ts`, `planDrawing.ts` | Med: `jspdf` already a dep; sheet layout work |
| 7 | Slabs/ceilings as editable surfaces | 4 | L | `schema/nodes/{slab,ceiling}.ts`, `ui/panels/floor-foundation-panel.tsx`, `lib/ceiling-edit-session.ts` | `src/model/spec.ts`, `src/builder/*`, `src/editor/EditorPanel.tsx` | High: touches builder + room rendering |
| 8 | Command palette + tool hotkeys | 3 | S | `ui/command-palette/*`, `store/use-command-registry.ts`, `lib/tool-shortcuts.ts` | `src/editor/EditorPanel.tsx`, new `src/editor/shortcuts.ts` | Low: UI only |
| 9 | IFC / STL / USDZ export | 4 | L | `lib/{ifc-export,print-export,usdz-export,portable-export}.ts` | `src/editor/EditorPanel.tsx`, `src/engine/Engine.ts` | High: IFC/3MF writers are large; IFC app exists separately |
| 10 | Terrain sculpt + site boundary | 3 | L | `tools/site/*`, `store/terrain-sculpt-mode.test.ts` | `src/site`/`src/landscape`, `src/model/spec.ts` (SiteSpec) | High: our terrain is procedural |
| 11 | MCP / agent tool surface | 3 | L | `packages/mcp/src/tools/*`, `core/agent-operations/*` | new `tools/mcp/`, `src/editor/ops.ts` | Med: schemas + validation, no GPU |
| 12 | Paint regions on surfaces | 3 | M | `tools/paint-region/*`, `schema/nodes/surface-paint-region.ts` | `src/model/spec.ts`, `src/engine/wallFinishes.ts` | Med: per-region material mapping |
| 13 | Item catalog upgrade (surface/shelf placement) | 3 | M | `tools/item/*`, `ui/item-catalog/*` | `src/furniture/catalog.ts`, `src/editor/furnitureEditing.ts` | Low-Med |

## 4. Top 8 — implementation approach in our architecture

**1. Room auto-detection from walls.** Add derived rooms, don't replace authored ones: keep `RoomSpec.poly` but add
`derived?: boolean` and `boundaryWallIds?: string[]` in `spec.ts`. New pure module `src/editor/roomDetect.ts` walks wall
segments from `LevelSpec.corners/walls`, emits polygonal cycles, filters outside/sliver cycles, and returns `RoomSpec[]`
tagged `derived`. `ops.ts` gains `syncRooms(spec, levelId)` called after wall add/delete/move; authored rooms win on overlap.
`PlanCanvas` shows derived rooms with a ghost fill and an "Adopt as room" tap. Undo: one `History.push` per wall commit that
changes topology. Phone: derived rooms auto-name (`Room N`) and get kind `living` until the user sets it. Read first:
`core/lib/space-detection.ts`, `components/tools/zone/zone-tool.tsx`.

**2. Measure tool + typed dimensions.** Add `Tool 'measure'` to `PlanCanvas`'s `TOOLS`; keep draft state local
(`{a,b}|null`) and render via `planDrawing.ts` (reuse `dimension()` at `planDrawing.ts:149`). Add a typed-entry parse helper
`src/editor/units.ts` accepting `6ft`, `180cm`, `5'11"`, returning metres, mirroring `lib/measurement-parser.ts` but without
`@pascal-app/lingo`. Typed wall length: a small overlay input during wall chaining that calls `drawWall` with an exact
length. No spec change (measurements are ephemeral), so no undo entries except "pin" (store in `LevelSpec.measurements?` if
we want persistence). Phone: tap-tap measure with the result pill anchored above the finger. Read first:
`store/use-measurement-draft.ts`, `lib/measurement-parser.ts`, `renderers/floorplan-dimension-edit-overlay.tsx`.

**3. Multi-select + clipboard + group transform.** Replace the single `Selection` with `Selection[]` in
`EditorPanel.tsx` and `PlanCanvas.tsx`. Add `src/editor/selection.ts` for hit-test/marquee (port the marquee math from
`tools/select/marquee-geometry.ts`). Add `src/editor/clipboard.ts`: `copy(selection)` deep-clones the relevant walls/openings/
furniture/rooms, remaps ids via `uid()`, and `paste(offset)` returns a new spec — one `History.push`. Group rotate: rotate
corner set + openings + furniture around the bbox centre in `ops.ts`. Phone: long-press to enter marquee, then a bottom bar
with Duplicate/Delete/Rotate. Read first: `lib/scene-clipboard.ts`, `components/editor/group-actions.ts`,
`components/tools/select/box-select-state.ts`.

**4. Levels panel + stair tool.** `LevelSpec.id/elevation/ceiling` already exist. Add `ops.ts:addLevel(spec, {name, elevation,
ceiling, copyFrom?})` (clone + re-key corners/room/wall/opening ids) and `duplicateLevel`. UI: turn the current `<select>`
(`EditorPanel.tsx:655`) into a small list with "+" and "Duplicate" (presets: walls only / everything). Add `ops.ts:addStair`
writing `StairSpec` and a `'stair'` tool in `PlanCanvas` (two taps → from/to; width default 0.9 m); `planDrawing.ts` already
draws stairs. Undo: normal spec push. Phone: stair from/to as drag with width stepper. Read first:
`ui/floating-level-selector.tsx`, `ui/level-duplicate-dialog.tsx`, `core/agent-operations/duplicate-level.ts`,
`systems/stair/stair-edit-system.tsx`.

**5. Snapping modes + alignment guides.** Add `src/editor/snapping.ts` with `'grid'|'lines'|'angles'|'off'` and per-context
defaults (walls=grid, furniture=lines). Thread a `snapMode` ref into `PlanCanvas` so `wallAnchor` and furniture `snap()` read it.
Alignment guides: while dragging a corner/wall, find collinear/parallel neighbours and draw guide lines in `planDrawing.ts`.
Typed wall entry shares the units parser from gap 2. Undo: unchanged (guides are preview-only). Phone: a snapping chip in the
drawing bar cycling modes. Read first: `lib/snapping-mode.ts`, `lib/world-grid-snap.ts`,
`store/use-alignment-guides.ts`, `tools/wall/wall-typed-entry.ts`.

**6. PDF plan/print sheet + schedules.** Add `src/editor/planExport.ts` that re-renders `planDrawing.ts` to a `jsPDF` page
(already `jspdf` in `package.json`) with title block, north arrow, scale bar, facade dimensions (reuse `facadeDimensions`), and
room schedule/area table derived from `roomGeometry`. Hook a "Save PDF plan" button into the file tab next to `exportJson`
(`EditorPanel.tsx:461`), using `saveFile`. Optional second sheet: door/window schedule from openings. No spec change, no undo.
Phone: same button, sheet preview scroll. Read first: `lib/floorplan/{floorplan-export.tsx,schedules.ts,sheet-export.ts}`,
`lib/floorplan/floorplan-pdfkit-document.ts`.

**7. Slabs/ceilings as editable surfaces.** Extend `LevelSpec` with `slabs?: SlabSpec[]` (`poly`, `thickness`, `elevation`,
`floor`) and relax `RoomSpec.ceiling` to also allow an explicit `ceilingId`. Add a `'slab'`/`'ceiling'` tool that reuses the
room polygon tracer (`drawingImport.ts`), writing nodes rather than only room props. Builder (`src/builder/platforms.ts`,
`rooms.ts`, `normalize.ts`) reads slabs first, then room finishes. Undo: spec push. Phone: tap polygon, then a thickness
stepper. Read first: `schema/nodes/{slab,ceiling}.ts`, `ui/panels/floor-foundation-panel.tsx`,
`lib/ceiling-edit-session.ts`.

**8. Command palette + tool hotkeys.** Add `src/editor/shortcuts.ts` mapping V/B/D/W/S/M + Shift chords to tools, gated off
inputs like `EditorPanel.tsx:169` already does for undo. Add a lightweight palette (`cmdk` not installed; a 150-line
`<dialog>` + filter list is enough) registered from a small command array (switch tab, toggle 2D/3D, add level, save PDF,
select room). No spec/undo impact. Phone: omit the palette, keep the hotkey hints in tooltips. Read first:
`lib/tool-shortcuts.ts`, `components/ui/command-palette/index.tsx`, `store/use-command-registry.ts`.

## 5. UX patterns worth copying

- **Per-context snapping chip** (grid/lines/angles/off) visible during a drag, not buried in settings — honest, one guide at
  a time (`lib/snapping-mode.ts`). Our drawing bar can host the same chip.
- **Dimension chips that are editable in place** (`floorplan-dimension-edit-overlay.tsx`): tap a dimension, type a new value,
  the wall resizes. This is the single biggest "feels professional" win.
- **Room labels with auto-fit** (hide when the room is too small) — `planDrawing.ts:179` already does this; keep it when adding
  auto-detected rooms.
- **Build panel as large room tiles** (Rectangle/Polygon/Walls) rather than a row of tiny icons — better on phones.
- **Level selector as a draggable list** with duplicate presets, not a `<select>`.
- **Empty/coach state** for new builds: Pascal's build panel lead copy; we already have `ed-coach` — extend it to mention
  auto-rooms and measuring.
- **Keyboard chords on Shift** so pan (WASD) stays intact, with tooltips printing the chord (`lib/tool-shortcuts.ts`).
- **Alignment guide beacons** in 3D and 2D so users see *why* something snapped.
- **One history step per gesture** — pause history during a drag, commit on release (our `History.replace` already supports this;
  use it consistently for every new tool).
- **Mobile tab bar with safe-area cap** (`min(env(safe-area-inset-bottom), 34px)`) — copy this CSS idea for our bottom sheets.

## 6. License note and candidate modules

Pascal is MIT (`LICENSE`, "Copyright (c) 2026 Pascal Group Inc."). Adapting code is allowed if we add an entry to
`THIRD_PARTY_NOTICES.md` (no such file exists in the repo today — it must be created) naming Pascal Editor, commit d1a23f1, and
the adapted files. Do not copy the whole monorepo; only the small, self-contained modules below are worth adapting directly.

Self-contained candidates (paths under `05-pascal-editor`, sizes = line counts):

| Module | Lines | Why adaptable |
|---|---|---|
| `packages/editor/src/lib/tool-shortcuts.ts` | 130 | Pure key→tool mapping; trivially portable. |
| `packages/editor/src/lib/measurement-parser.ts` | 123 | Unit parsing; depends on `@pascal-app/lingo`, so port the idea, not the import. |
| `packages/editor/src/lib/quick-measurement.ts` | 109 | Pointer scheduler, no scene deps. |
| `packages/editor/src/lib/world-grid-snap.ts` | 232 | Pure grid math. |
| `packages/editor/src/lib/snapping-mode.ts` | 207 | Pure mode→flags mapping with per-context table. |
| `packages/editor/src/lib/wall-nudge.ts` | 131 | Arrow-key wall nudging, geometry only. |
| `packages/editor/src/lib/continuation.ts` | 119 | Wall continuation modes. |
| `packages/editor/src/components/tools/select/marquee-geometry.ts` | 155 | Marquee hit math. |
| `packages/editor/src/components/tools/select/screen-rectangle-selection.ts` | 84 | Screen-space rect selection. |
| `packages/editor/src/lib/floorplan/geometry.ts` | 212 | Plan geometry helpers. |
| `packages/editor/src/lib/floorplan/open-wall-ends.ts` | 163 | Plan wall-end rendering. |
| `packages/editor/src/lib/floorplan/schedules.ts` | 346 | Room/door/window schedules (adapt to plain data). |
| `packages/editor/src/lib/zone-name.ts` | 17 | Room naming helper. |

Not worth adapting (too coupled to Pascal's scene/store): `scene-clipboard.ts` (773), `hooks/use-keyboard.ts` (915),
`history-control.ts` (567), `glb-export.ts` (1961), `portable-export.ts` (1216), `print-export.ts` (735),
`floorplan-export.tsx` (1097), `floorplan-pdfkit-renderer.ts` (725). Read them for *approach*; reimplement against our spec.

Our export today (`src/editor/EditorPanel.tsx:461-490`) covers JSON + GLB + Sweet Home 3D; the highest-leverage additions are a
PDF plan/sheet (gap 6) and IFC later. Our import (`sweetHomeImport.ts`, `drawingImport.ts`) is already stronger than Pascal's mesh import for the buyer workflow, so keep it.
