TASK=layout. Read tools/agents/COMMON.md first and follow it.

Goal: furniture layouts an interior designer would sign off. The owner's complaint: "who lays out a room like this"
(desk shoved against the wall by the bed with the rest of the room unusable, sofas facing nothing, art over doors).

A previous agent started porting the floor-object constraint solver from allenai/Holodeck (Apache-2.0;
modules/floor_objects.py: grid/DFS placement with constraints global edge/middle, distance near/far, position
in-front-of/side-of, alignment center, rotation face-to) into src/layout/ (constraints.ts, solver.ts, room.ts,
templates.ts, relayout.ts) and was interrupted — the code is partial and unreviewed. Finish it properly:
1. Review/complete the solver and room templates (bedroom: bed headboard centred on the longest solid wall, not under a
   window or facing straight into the door, nightstands both sides, rug under the lower 2/3 of the bed, dresser/desk
   opposite or beside; living: sofa facing the focal point (fireplace / media console / main view window), coffee table
   ~0.45 m in front, 1-2 chairs angled in, rug anchoring the group; office: desk facing into the room or perpendicular to
   the window; dining: table centred (under the pendant) with chairs all round and 0.9 m clearance). Fixed/plumbing items
   (kitchenRun, island, vanity, toilet, tub, shower, fireplace, built-ins) stay put as obstacles. Hard constraints come
   from the existing lint (src/model/lint.ts: in-wall, overlap, door clearance, window blocking, circulation flood-fill)
   — reuse it. Footprints: real geometry bounds (src/test/lintHarness.ts). Wall snapping (src/furniture/snap.ts) runs after.
2. A tool that re-lays-out chosen rooms of a home and writes the result back into the spec file's `furniture` array
   (see /home/user/cuby-src/tools/layoutfix.mjs for reading/writing specs and running the brief/lint tests; the brief
   tests write docs/layout/<id>.md ASCII room maps). Keep each room's inventory; drop an item only if it cannot fit.
3. Apply to la-rebuild (17 lint violations), desert-1118 (13), woodland-modern (2; especially the Primary Suite) and
   desert-694 (2). Don't touch src/model/homes/aspen.ts (another agent owns it). Accept a room only if its lint count
   doesn't get worse and its ASCII map reads better. Lower src/test/lint-budget.json to the new counts and regenerate the
   furniture/lint json snapshots via those tests.
4. Unit tests for the solver (a couple of synthetic rooms) in src/layout/*.test.ts.

Verify: `npx vitest run src/test src/layout`, then walk-view screenshots of the re-laid-out rooms (views in each spec,
e.g. great, primary; build + view.cjs), and gemini-qa asking "is this furniture layout sensible and realistic?".
