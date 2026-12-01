TASK=interior-qa-1. Read tools/agents/COMMON.md first.

## Owner's report
"This lamp is floating, and make other such furniture and fixture fixes. Make the interior design packages better and more professional."
Screenshot: /tmp/cuby-shots/interior-qa-1/input/floating-lamp-canyon-modern.jpg (phone, Canyon Modern = woodland-modern, Walk in, Great Room, view
?home=woodland-modern&view=great). A large cream cylindrical shade hangs in mid air at head height beside the kitchen island, with no cord, rod or canopy.
Likely the island pendant (live/src/furniture/catalog.ts: `pendant` with `y: 'ceiling'` and the drop computed near line 657-668 from the table top and
pendantShadeDepth in furniture/procedural/dining.ts) rendered without any suspension, and possibly oversized. Also visible in the same shot: a navy door frame
(check whether that is intended), the very plain sofa, tall slab-like sofa back. Reproduce it first and find the real cause.

## Do
1. FIX THE REPORTED BUG at its root. A pendant must read as a pendant: ceiling canopy, a cord or rod to the shade, bottom of the shade 30-36 in (76-91 cm)
   above the counter or table, shade size proportionate (a 14-24 in drum or dome over an island), correct light position (the glow source inside the shade).
2. PHYSICAL PLAUSIBILITY VALIDATOR. Write tools/qa/interior-validate.mjs (headless, runs in node or the existing playwright harness, no GPU needed) plus a
   vitest. For EVERY home, every interior style/package and every level it checks and reports (JSON + markdown table):
   - FLOATING: each placed object's lowest point must rest on the floor or on another object's top surface (tolerance 2 cm), or be mounted on a wall at a
     plausible height (art, mirrors, sconces, TV, shelves, curtain rods) or on the ceiling with a visible cord/stem (pendants, chandeliers). Flag anything else.
   - INTERPENETRATION: object-object and object-wall/door/window overlaps beyond 3 cm, furniture blocking a door swing or an egress path (min 91 cm), anything
     poking through a wall or the floor, chairs inside tables, rugs under walls.
   - SCALE: bounding boxes against realistic ranges per type (sofa 180-260 x 85-105 cm, dining chair seat 43-48 cm, counter 90-94 cm, lamp shade 25-60 cm,
     bed sizes, TV 50-75 in...). Flag out-of-range.
   - ORIENTATION: seating faces its focal point (TV, fireplace, view, table), stools face the counter, beds head against a wall, art faces into the room.
   - FIXTURES: every lighting fixture has a visible mount and plausible position; faucets sit on a sink or wall; hoods above ranges; mirrors above vanities;
     no light source floating away from its fixture; door and window trim present; no z-fighting rugs or art.
   Make it fast (under 60 s for all homes) and make it a vitest gate so future staging changes cannot reintroduce these.
3. FIX EVERYTHING IT FINDS in the current staging, catalog data and procedural pieces for all public homes, and the private LA Rebuild home (in the private
   build only). Prefer fixing the generating rule (catalog mount rules, staging, snap, procedural meshes) over per-home nudges.
4. WALK EVERY ROOM. For each home, render a walk-in view of each main room at phone and desktop size (use the existing tools/shot.cjs or view harness with the
   view ids) and look at every image for things the validator cannot see: weird scale, unsupported shelf items, flat-looking fixtures, ugly backs of furniture
   facing the camera, missing cabinet hardware, bare walls, plain blocky objects, harsh specular. Write docs/interior-qa.md listing what you found, what you
   fixed, and what remains (with image links). Remaining items must each have a one-line reason.
5. PROFESSIONAL POLISH PASS on the existing design: fix or improve obvious design-quality gaps you see while walking the rooms, using the recipes in
   docs/interiors/*.md and live/src/furniture/recipes/*.json as the standard (rug sizing under front legs of seating, coffee-table distance 35-45 cm, art centre
   at 145 cm, console and lamp pairings, curtains at ceiling height, plants in corners, consistent finishes). Keep each change small and data-driven.

## Constraints
- Do not touch the new pack models or catalog merging (furniture-* pack tasks and the later integrator own those); your fixes are to rules and existing assets.
  Another task will re-stage homes from recipes later and must pass your validator, so keep the validator generic (it must work on any staging output).
- Artifact only: no network at runtime, no WASM, no deploys, no pushes. Public build must not contain LA Rebuild data.
- Do not touch desktop-perf-2 files (groundMaterial, post, quality) or the Showcase/hotspot UI beyond trivial imports.

## Acceptance
- /tmp/cuby-shots/interior-qa-1/: before/after of the reported lamp (phone and desktop), the validator report before (count of issues by type per home)
  and after (zero errors, listed warnings), walk-in contact sheets per home. Look at every image yourself.
- The validator runs in under 60 s, has a vitest, and is documented in tools/qa/README or the file header. tsc, vitest, build green.
