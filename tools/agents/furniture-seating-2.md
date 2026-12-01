TASK=furniture-seating-2. Read tools/agents/COMMON.md, then tools/agents/furniture-common.md (the shared spec: pack format, sourcing, budgets, CPU rules) first and follow it.
Your short key prefix is `se_`. Your category size budget is 16 MB (+ lods).

## You own
SEATING. Sofas and sectionals (at least 4 distinct modern designs: a deep linen or boucle sofa, a leather sofa, a modular sectional,
a compact two-seater), lounge and accent armchairs (4 designs incl. a mid-century leather lounge and a curved boucle chair), benches and ottomans,
poufs, dining chairs (3 designs: upholstered, wishbone/woven, sculpted wood), counter and bar stools (2-3 designs), office chair, outdoor-safe lounge chair is
NOT yours. Replace the current sofa_linen, sofa_beige, SheenChair, modern_arm_chair_01, dining_chair_bentwood, bar_stool_wood, bench_upholstered
and lounge_chair with better ones where you find them (re-fetch the full-resolution originals of those first: they are already credited Sketchfab CC BY).
START with an audit: contact sheet of the CURRENT seating (all keys in live/src/furniture/assetModels.json) with triangles and texture sizes, in
docs/furniture/audit.md, so the owner can see what looked like toy blocks. Cushion silhouettes, seams, welting and fabric weave must read at 1.5 m.

## Do
1. Read docs/interiors/*.md and live/src/furniture/recipes/*.json if present (professional-interior recipes from parallel research) and note which pieces,
   proportions and finishes each style calls for in YOUR category.
2. Shortlist, render, judge and cut as in the shared spec. Prefer variety: each home style needs distinct pieces, not one model everywhere.
3. Process and write the pack (models, lod50, manifest live/src/furniture/packs/furniture-seating-2.json), docs/furniture/furniture-seating-2.md and the contact sheets.
4. Do not integrate: no catalog, assetModels, staging or layout edits. The integrator does that after all packs are merged.

## Acceptance
- /tmp/cuby-shots/furniture-seating-2/ with the shortlist sheet, the picked sheet at desktop and phone size, and report.md. Look at every image yourself.
- Every model has a verified credit; total size within budget; tsc and the existing tests still pass (you add only data and tools files).
