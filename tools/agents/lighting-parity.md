TASK=lighting-parity. Read tools/agents/COMMON.md first and follow it.

## Why
The previous task (varA-lighting, merged) replaced our bakes with Blender Cycles lightmaps (tools/bake-lightmaps.py,
live/src/engine/lightmaps.ts, day + golden atlases per home). The visual result barely changed: Gemini scored the
Woodland Modern interior 3.0 -> 3.5/10 and the before/after images are almost identical
(/tmp/cuby-shots/varA-lighting/lighting-interior-before-after.jpg, critique /tmp/cuby-shots/varA-lighting/gemini-qa.txt:
no visible bounce light from sun patches, crushed black furniture, hard detached contact shadows, dark night interiors).
The owner explicitly prefers Variant A's lighting. Your job is to reach visible parity with Variant A's REAL-TIME view and
prove it with matched side-by-side images.

## Step 1 — get a real reference (do not skip)
Variant A lives at /home/user/luminousink/5686g/studio (read-only: never write inside it). Copy it:
`rsync -a --exclude node_modules --exclude dist /home/user/luminousink/5686g/studio/ /tmp/varA-run/` then in /tmp/varA-run
run `npm ci` (network is on), `npm run build`, and serve dist with its tools/csp-preview.mjs (or `npx vite preview`).
Its README/HANDOFF explain URLs/query flags (e.g. entering the studio directly, choosing plan + view + time). Capture
Variant A real-time screenshots with Playwright (headed, software GL like tools/view.cjs does) for the homes both apps
share: Woodland Modern (great room, kitchen, primary bedroom, hero exterior) and Modern Farmhouse (great room, exterior),
at golden hour (~17:30) and midday (~12:00), desktop 1600x1000. Then capture OURS at the same home/room/time with camera
poses as close as you can match (tools/view.cjs --actions; engine.nav.jumpTo / engine.setHour). Build a side-by-side
contact sheet (Variant A left, ours right) — this is the yardstick for everything below. Note: Variant A's
public/gallery/*.webp are OFFLINE Cycles beauty renders, not real time; compare real time to real time.

## Step 2 — find out why our bake has so little effect
Instrument before changing: render one interior with (a) lightmap only, (b) live lighting only, (c) combined; log the
lightmap's mean contribution vs the live ambient/probe/hemisphere contribution, and `lightmapStatus`-style binding info
for every mesh class (walls, floor, ceiling, cabinets, furniture). Read how Variant A combines them (HANDOFF.md
"Interior lightmaps": the bake REPLACES diffuse environment lighting, direct sun stays live, reflections preserved;
furniture contributes occlusion to the bake) and src/engine/bake/, src/engine/env/, src/engine/render/ (exposure anchors,
meter, room exposure EV). Likely culprits to check, in our code: lightmap intensity/scale or RGBE decode range; the bake
being added on top of (instead of replacing) ambient/hemisphere/probe diffuse so it is washed out; interior tone mapping
(post.ts uses NEUTRAL indoors vs AGX outdoors) and the auto-exposure meter re-normalising the brighter bake away;
bake missing sun bounce or using too few diffuse bounces; furniture neither receiving the bake nor contributing
occlusion (=> floating furniture, crushed blacks); albedos far too dark (black sofa/armchair).

## Step 3 — fix, in priority order, re-checking the contact sheet after each
1. Bake really drives indoor diffuse light (replace, not add), with visible warm bounce from sun patches onto ceiling and
   walls; correct exposure so the room reads like Variant A (bright, soft, warm, low contrast) at golden hour and midday.
2. Furniture: contact occlusion under/around every piece (baked into floor/wall atlases from furniture occluders, and/or
   cheap per-piece blob AO that follows the active interior style); no pure-black silhouettes (clamp/raise dark albedos,
   proper fabric roughness/sheen).
3. Night (21:00): interior fixtures as real light sources with bounce (bake a night preset if needed within the file
   budget, or emissive + a few shadowless point/rect lights per room on medium/high), blue-hour ambient outside.
4. Exterior day sky/ground balance if it looks wrong vs Variant A.
Re-bake every home whose geometry/recipe changed (all six), keep signatures/fallback working. LA Rebuild has five
interior styles (live/src/model/homes/laRebuildStyles.ts): the bake must stay valid (or degrade gracefully) when the
style swaps furniture — check how varA-lighting handled it (la-rebuild-styles test) and keep that test green.

## Constraints and acceptance
- Phone tiers: low/medium draw calls and triangles within +10% of current; no new per-frame full-screen passes on low.
- Artifact file budget: currently ~243 of 512 files; you may add at most 15.
- Deliverables in your report: the Variant A vs ours contact sheet BEFORE and AFTER your work (paths), Gemini critique of
  the AFTER sheet asking "rate photoreal interior lighting 1-10 for each side" (target: ours within 1 point of Variant A,
  and >= 7), a luminance-histogram check (share of pixels below 2% luminance in interior views < 3%), fps/calls/triangles
  before/after on phone low + medium, tests run, goldens regenerated.
