TASK=furniture-decor-2. Read tools/agents/COMMON.md, then tools/agents/furniture-common.md (the shared spec: pack format, sourcing, budgets, CPU rules) first and follow it.
Your short key prefix is `dc_`. Your category size budget is 14 MB (+ lods).

## You own
DECOR, LIGHTING, TEXTILES, PLANTS AND ART. Rugs (flat-weave, wool shag, jute, Persian-inspired; 5x8, 8x10, 9x12 ft, as thin meshes with normal maps and fringe
where right), curtains and sheers on rods, floor lamps (arc, tripod, paper, tubular), table lamps (ceramic, brass, rattan), wall sconces, chandeliers and
pendants (not kitchen), plants (fiddle leaf, olive, monstera, snake plant, pampas, succulents in good pots, large floor planters), vases, ceramics,
books and magazines, candles, trays, baskets, throw blankets and pillows as separate props, mirrors (round, arched, full-length), framed art and posters
(these are mostly textures: produce 6 original abstract/landscape art textures YOURSELF procedurally or from CC0 art, never from copyrighted art), TV (flat
panel with a dark glossy screen), fireplace surrounds and an animated-fire-ready hearth mesh (a separate fire card is added later), clocks, sculpture.

## Do
1. Read docs/interiors/*.md and live/src/furniture/recipes/*.json if present (professional-interior recipes from parallel research) and note which pieces,
   proportions and finishes each style calls for in YOUR category.
2. Shortlist, render, judge and cut as in the shared spec. Prefer variety: each home style needs distinct pieces, not one model everywhere.
3. Process and write the pack (models, lod50, manifest live/src/furniture/packs/furniture-decor-2.json), docs/furniture/furniture-decor-2.md and the contact sheets.
4. Do not integrate: no catalog, assetModels, staging or layout edits. The integrator does that after all packs are merged.

## Acceptance
- /tmp/cuby-shots/furniture-decor-2/ with the shortlist sheet, the picked sheet at desktop and phone size, and report.md. Look at every image yourself.
- Every model has a verified credit; total size within budget; tsc and the existing tests still pass (you add only data and tools files).
