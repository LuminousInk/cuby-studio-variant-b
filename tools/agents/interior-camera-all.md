TASK=interior-camera-all. Read tools/agents/COMMON.md first and follow it.

## Context
la-rebuild-polish-4 (report tools/agents/la-rebuild-polish-4-report.md) gave LA Rebuild "listing photography" interior
views: level camera (pitch 0 ±2°) with vertical lens shift (`lensShift` in the view spec, model/spec.ts; Navigator
supports it incl. stills and saved state), eye height 1.20–1.40 m, landscape vertical FOV 46–54°, portrait phone poses
with their own pos/target and 60–70° horizontal FOV (`portrait: { pos, target, horizontalFov, lensShift }`). Compare
/tmp/cuby-shots/la-rebuild-polish-4/desktop-before-after.jpg (before rows vs after rows): straight verticals, no edge
stretching, compositions from a corner/doorway towards the light.

The other homes still use the old down-pitched, wide-angle authored interior views (vertical FOV ~57–66°, up to ~100°
portrait). Homes: woodland-modern ("Canyon Modern", live/src/model/homes/woodland.ts), modern-farmhouse, aspen,
desert-694 ("Palisades 694"), desert-1118 ("Palisades 1118").

## Do
1. Re-author every authored interior (`mode: 'walk'`) view of those five homes as listing shots using the same lens
   rules as LA (level + lensShift, eye 1.20–1.40 m, desktop vFOV 46–54°, separate portrait poses with 60–70° hFOV).
   Two-point perspective, foreground anchor, shoot towards the windows/light, the room's hero (sofa+fireplace,
   island, bed, vanity — never a toilet) clearly framed, no camera inside furniture or walls (use the viewspot
   clearance checks in live/src/test/viewspots*.ts).
2. Exterior orbit views and LA Rebuild: do NOT change.
3. If the LA window "daylight veil" (engine/windowEnvironment.ts) makes window views look foggy/frosted in these homes,
   note it in the report with screenshots but do not retune it here (another task owns lighting).

## Acceptance
- Per home: before/after contact sheet of all interior views at desktop high 1600x1000 and phone low 390x664
  (save under /tmp/cuby-shots/interior-camera-all/). Look at every image yourself.
- viewspot tests green; only the viewspot/clearance goldens of these five homes regenerated (list them).
- tsc clean; no draw-call or triangle budget change beyond ±5% on phone low (report per home).
