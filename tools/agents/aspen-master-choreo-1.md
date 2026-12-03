TASK=aspen-master-choreo-1. Read tools/agents/COMMON.md first. Depends on aspen-master-scene-1 (merged: tools/aspen-master/scene.mjs, camera.mjs, render.mjs, TIMING.md, CONFLICTS.md). Build on it. Do not redo it.

## Goal
Add the **26-second construction choreography** to the clean scene: the house is assembled in front of one continuous camera orbit. Nothing fades, dissolves, scales up from zero or pops. Every part is a visible physical object from its staging position until it locks in place. The camera never stops (camera.mjs is fixed; do not touch it).

## Choreography (time in seconds, from the master prompt, section 4)
| Time | Stage | Seen |
|---|---|---|
| 0 - 1.6 | Cleared lot | Graded pad, white stake/string outline of the footprint, site equipment present. |
| 1.6 - 4.6 | Helical piles | Steel helical piles rotate and screw down at the grid points, one after another along each line, small soil displacement. Pile caps follow. |
| 4.6 - 9.75 | Steel frame | Floor beams and joists slide from stacks onto the piles; wall tracks lay down; steel C-studs lift from the fabrication container and slot into tracks wall by wall; headers over openings; roof rafters and purlins bridge in from +Z. Each member is physically carried and screwed into place. |
| 9.75 - 13 | Rough-ins | Ducts, pipes and conduits slide into the frame bays. |
| 13 - 16.25 | Weather-tight | Gray insulated panels slide from pallet stacks into wall and roof positions, then roofing sheets. |
| 16.25 - 20 | Style | Cladding boards/panels, trims and deck boards installed piece by piece (first wood-look finish). |
| 20 - 26 | Glass + doors | Window units, the wide great-room sliders, garage doors and entry door travel in and lock in. At t=26 the model equals the finished house from scene-1 (the same geometry, hidden swap only if identical). |

## Rules for the parts
- Procedural members built from the wall footprints in aspen.ts (you cannot get individual studs from the merged GLB-style meshes; the spec is the source). Store per part: start, end, t_start, t_end. Position = lerp(start, end, smoothstep(clamp((t - t_start)/(t_end - t_start)))). Parts may ease, the camera may not. At most about 4 s per part; many small staggered deliveries, never one block appearing.
- Every part is visible from the start of its move (on a pallet, in a stack, in the container doorway, on the ground mats) and travels a visible path. Nothing pops in.
- **Materials:** all structural members are galvanized cold-formed steel (slight roughness). NO wood, NO lumber, NO wood pallets (steel or plastic skids), NO plywood sheathing. Wood only appears as the Style finish (16.25 - 20 s).
- **No solar panels. No cranes, excavators, loaders or trucks.** Parts are carried by their own animation.
- **Site equipment** (stays in the front-of-site yard area behind the house as seen from the start camera): white 20 ft container fabrication unit with open doors; yellow-pole camera/light masts; gray insulated-panel stacks on pallets with yellow safety-tape perimeter; black steel connector pallets; dark ground mats; gray scaffold railings.
- **Front yard** setback 60 ft (about 18.3 m) between the street edge and the garage-door face, driveway running through it. Clean graded surface, a few low native plants at the edges only.
- Roof: follow aspen.ts. If the master prompt's 8-degree monoslope (locked decision) disagrees with aspen.ts, keep aspen.ts and add the item to CONFLICTS.md (scene-1 already logs the roof conflict; extend it with the stage-specific parts).
- The rule "no parts intersect or float": check at t = 3, 7, 11, 15, 18, 23 with a bounding-box overlap check for members that are supposed to be attached, and record the result.

## Deliverables
1. `tools/aspen-master/choreo.mjs`: stage table, part list (generated deterministically from aspen.ts with a fixed seed), `partsAt(t)` returning positions/visibility, and a `choreoReport()` that prints part counts per stage, max simultaneous movers and the intersect/float check.
2. Wire it into `scene.mjs` (add an optional `t` argument; the static scene from scene-1 must still work with no choreography).
3. Smoke renders: frames at t = 0.8 s, 3.0 s, 7.0 s, 11.5 s, 15.0 s, 18.0 s, 22.0 s, 25.9 s at 1280x720 into `$RENDERS/aspen-master/smoke-choreo/`. View them all yourself (Read the JPEGs). Fix anything that floats, intersects, pops or shows wood before the frame stage. Report which frames you checked.
4. `tools/aspen-master/CHOREO.md`: the stage table as implemented, part counts, any deviation from the table, and why.

## Rules
Same as scene-1: no deploy, no push, no network, no credits, no private data, no renders in git. Do NOT change camera.mjs. Keep the static scene working with no `t`.

## Acceptance
choreoReport passes the no-pop/no-float check, the eight smoke frames exist and you have looked at them, CHOREO.md is written, and the final report lists what is correct and what is still wrong, honestly.
