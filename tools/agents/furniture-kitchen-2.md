TASK=furniture-kitchen-2. Read tools/agents/COMMON.md, then tools/agents/furniture-common.md (the shared spec: pack format, sourcing, budgets, CPU rules) first and follow it.
Your short key prefix is `kt_`. Your category size budget is 7 MB (+ lods).

## You own
KITCHEN AND DINING DRESSING. Pendant lights over islands (3 styles), counter/bar stools only if seating owner leaves a gap (coordinate by naming: you do NOT do stools),
appliances (counter-depth fridge, range with hood, built-in oven, microwave drawer, dishwasher front, espresso machine, kettle, toaster, stand mixer), sinks
and faucets, kitchen islands as freestanding pieces, cookware and dining props (bowls, plates, glasses, cutting boards, fruit bowl, olive oil, herbs, cookbooks,
pitchers, salt and pepper), dining table centrepieces, bar trays, wine rack and bottles. Everything must be recognisably premium and in correct real-world scale
(a 36 inch range, a 30 inch fridge, counter height 36 inch).

## Do
1. Read docs/interiors/*.md and live/src/furniture/recipes/*.json if present (professional-interior recipes from parallel research) and note which pieces,
   proportions and finishes each style calls for in YOUR category.
2. Shortlist, render, judge and cut as in the shared spec. Prefer variety: each home style needs distinct pieces, not one model everywhere.
3. Process and write the pack (models, lod50, manifest live/src/furniture/packs/furniture-kitchen-2.json), docs/furniture/furniture-kitchen-2.md and the contact sheets.
4. Do not integrate: no catalog, assetModels, staging or layout edits. The integrator does that after all packs are merged.

## Acceptance
- /tmp/cuby-shots/furniture-kitchen-2/ with the shortlist sheet, the picked sheet at desktop and phone size, and report.md. Look at every image yourself.
- Every model has a verified credit; total size within budget; tsc and the existing tests still pass (you add only data and tools files).
