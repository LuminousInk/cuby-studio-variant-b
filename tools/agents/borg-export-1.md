TASK=borg-export-1. Read tools/agents/COMMON.md, tools/agents/borg-rules.md and docs/borg/TRIAGE.md first and follow them.

## Goal
Give Cuby Studio real architect deliverables, "photo -> plan -> 3D -> drawings -> BIM": export any home (and any home the user drew from
scratch) as (1) a drawing set (PDF + SVG), (2) a CAD plan (DXF), (3) a BIM model (IFC4). All client-side, offline, no new runtime network.

## Absorb (references in /home/user/research/borg, read-only)
- 03-archlang (MIT, TypeScript): how it turns plans into SVG/DXF/PDF, its dimension/annotation conventions, geometry validation and lint
  rules. Reuse or vendor the renderer modules that fit (with notices) or re-implement the parts you need.
- 10-autocad-mcp (MIT; read its headless ezdxf backend): DXF layer names, dimension styles, linetypes, title block conventions.
- 02-roomsmith (MIT): measured-drawing and design-report conventions (what a good measured plan and schedule contain).
- 13-ifc-lite (MPL-2.0): use ONLY as an unmodified dev-time tool to validate our IFC output (parse, entity counts, geometry bounds);
  do not copy its files. Pin the npm version (>= 2 weeks old), install in a scratch dir outside the repo.
- 14-openconstructiondesign (AGPL) and 12-bimwright: ideas only (what a BIM element set and property sets look like).

## Do
1. Drawing set from the HomeSpec (live/src/model/spec.ts and the exterior/interior models):
   - One plan sheet per level: wall poche, door swings, window symbols, stairs, room names with areas, overall and per-room dimension
     strings, grid/north arrow/scale bar, title block (home name, level, scale, date, "Cuby Studio"), area summary table.
   - Door and window schedules and a room schedule (sizes, areas, finishes) as a table sheet.
   - Four exterior elevations (N/E/S/W) as clean orthographic line drawings from the real geometry (edge projection to SVG with
     hidden-line culling good enough to read; sky/ground line, level marks, material labels). If hidden-line is too hard, silhouette
     + feature edges with depth-sorted fill is acceptable; say what you did.
   - PDF (jspdf is already in the project; vector output, ARCH D or A1 landscape) and SVG per sheet.
2. DXF export (R2010-ish ASCII, written by us in TypeScript, no heavy dependency): layers A-WALL, A-DOOR, A-GLAZ, A-STRS, A-ANNO-DIMS,
   A-ANNO-TEXT, A-AREA, A-FURN, units stated, real dimensions (DIMENSION entities if feasible, else lines+text), one block or one
   layout offset per level. Validate by reading it back with `ezdxf` (MIT) in a throw-away venv (python3 -I) in a QA script, and
   confirm layer/entity counts.
3. IFC4 export (SPF text, our own small writer): IfcProject > IfcSite > IfcBuilding > IfcBuildingStorey per level; IfcWall (extruded
   footprint with thickness and height), IfcSlab per level, IfcRoof (simplified), IfcOpeningElement + IfcDoor/IfcWindow with sizes,
   IfcSpace per room with area, IfcStair, IfcFurnishingElement for placed furniture (bounding-box geometry + name), IfcMaterial names for
   cladding/finishes, basic Pset_WallCommon/Pset_DoorCommon quantities. Georeference not required. Validate with ifc-lite (dev tool)
   and with a structural self-check (all #ids resolve, units, no dangling references); report entity counts per home.
4. UI: an "Export" section in the existing File tab / share menu of the editor (live/src/editor/EditorPanel.tsx and the App share
   menu): Drawings (PDF), CAD plan (DXF), Plan (SVG), BIM (IFC). Use the SAME download helper the brochure/GLB export uses so
   downloads work inside the claude.ai artifact (grep how brochure.ts / GLB export save files; the artifact has the `downloads`
   capability). Disable cleanly with a message when a home has no walls. Keep the export code in a lazy chunk (no weight on first load).
5. Works for all five public homes, for LA Rebuild in the private build only (the CUBY_PUBLIC build must not contain LA data), and for
   a blank build the user drew in the editor (live/src/editor/drawingImport.ts blankPlan). Write sample outputs for two homes to
   docs/borg/samples/ (small: PDF, DXF, IFC, SVG per home) and describe how to open them (Revit/ArchiCAD/Blender/FreeCAD/LibreCAD).

## Acceptance
- Screenshots (/tmp/cuby-shots/borg-export-1/): rendered pages of the PDF for Canyon Modern and a drawn-from-scratch home; the DXF
  opened/rendered via ezdxf (matplotlib backend) and the IFC checked by ifc-lite. Look at every image: dimensions legible, nothing
  overlapping, door swings correct, scale right (measure a known wall).
- Unit tests (vitest) for the DXF/IFC writers and drawing geometry; QA scripts in tools/qa/. tsc, vitest, production build green.
- THIRD_PARTY_NOTICES.md entries for everything absorbed or used as a tool; no GPL/AGPL code copied.
- First-load weight unchanged (lazy chunk). Artifact < 300 files.
