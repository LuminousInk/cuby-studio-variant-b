TASK=furniture-bedbath-2. Read tools/agents/COMMON.md, then tools/agents/furniture-common.md (the shared spec: pack format, sourcing, budgets, CPU rules) first and follow it.
Your short key prefix is `bb_`. Your category size budget is 12 MB (+ lods).

## You own
BEDROOM AND BATH. Beds with full bedding (king, queen, twin; upholstered headboard, oak platform, canopy-free), duvets, throws and pillows as part of the bed
mesh or separate small props, benches at the foot of the bed, bedside lamps are NOT yours (decor owns lamps); freestanding and built-in bathtubs,
vanities (single and double, floating and furniture style), basins and faucets, toilets, shower screens and heads, towel rails, bath mirrors, bath stools,
laundry baskets, towels. Replace bed_dark_headboard, bed_oak_linen and bath fixtures where you find better. Bedding must have believable folds, a pillow
set and soft normal detail; no flat slabs.

## Do
1. Read docs/interiors/*.md and live/src/furniture/recipes/*.json if present (professional-interior recipes from parallel research) and note which pieces,
   proportions and finishes each style calls for in YOUR category.
2. Shortlist, render, judge and cut as in the shared spec. Prefer variety: each home style needs distinct pieces, not one model everywhere.
3. Process and write the pack (models, lod50, manifest live/src/furniture/packs/furniture-bedbath-2.json), docs/furniture/furniture-bedbath-2.md and the contact sheets.
4. Do not integrate: no catalog, assetModels, staging or layout edits. The integrator does that after all packs are merged.

## Acceptance
- /tmp/cuby-shots/furniture-bedbath-2/ with the shortlist sheet, the picked sheet at desktop and phone size, and report.md. Look at every image yourself.
- Every model has a verified credit; total size within budget; tsc and the existing tests still pass (you add only data and tools files).
