TASK=furniture-outdoor-2. Read tools/agents/COMMON.md, then tools/agents/furniture-common.md (the shared spec: pack format, sourcing, budgets, CPU rules) first and follow it.
Your short key prefix is `od_`. Your category size budget is 7 MB (+ lods).

## You own
OUTDOOR. Patio dining sets, lounge sofas and sectionals with cushions, Adirondack and sun loungers, daybeds, hanging chairs, umbrellas, fire pit tables and
stone fire pits, outdoor rugs, planters and large pots, outdoor lanterns and string-light props, BBQ and outdoor kitchen pieces, hammock, pool loungers and
towels, garden benches, trellis and pergola furniture props. Climate: Southern California (teak, powder-coated aluminium, rope, sunbrella-type fabric).
Replace f_outdoorChair (outdoor_table_chair_set_01) where you find better.

## Do
1. Read docs/interiors/*.md and live/src/furniture/recipes/*.json if present (professional-interior recipes from parallel research) and note which pieces,
   proportions and finishes each style calls for in YOUR category.
2. Shortlist, render, judge and cut as in the shared spec. Prefer variety: each home style needs distinct pieces, not one model everywhere.
3. Process and write the pack (models, lod50, manifest live/src/furniture/packs/furniture-outdoor-2.json), docs/furniture/furniture-outdoor-2.md and the contact sheets.
4. Do not integrate: no catalog, assetModels, staging or layout edits. The integrator does that after all packs are merged.

## Acceptance
- /tmp/cuby-shots/furniture-outdoor-2/ with the shortlist sheet, the picked sheet at desktop and phone size, and report.md. Look at every image yourself.
- Every model has a verified credit; total size within budget; tsc and the existing tests still pass (you add only data and tools files).
