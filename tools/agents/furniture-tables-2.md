TASK=furniture-tables-2. Read tools/agents/COMMON.md, then tools/agents/furniture-common.md (the shared spec: pack format, sourcing, budgets, CPU rules) first and follow it.
Your short key prefix is `tb_`. Your category size budget is 9 MB (+ lods).

## You own
TABLES AND STORAGE. Coffee tables (round, rectangular, nested pair; stone, oak, travertine, glass-and-metal), side and end tables, console tables,
dining tables (rectangular 6-8 seat, round 4-5 seat, oak or stone top), desks (writing desk, standing desk), sideboards and credenzas, TV consoles,
bookcases and open shelving, dressers and chests, nightstands, wardrobes/armoires, entry benches and shoe storage, bar carts. Replace the current
coffee_table_round_01, dining_table_trestle, nightstand_oak, sideboard_midcentury where you find better ones. Wood grain, stone veining and real edge
details (chamfers, reveals, tapered legs) must read; no flat boxes.

## Do
1. Read docs/interiors/*.md and live/src/furniture/recipes/*.json if present (professional-interior recipes from parallel research) and note which pieces,
   proportions and finishes each style calls for in YOUR category.
2. Shortlist, render, judge and cut as in the shared spec. Prefer variety: each home style needs distinct pieces, not one model everywhere.
3. Process and write the pack (models, lod50, manifest live/src/furniture/packs/furniture-tables-2.json), docs/furniture/furniture-tables-2.md and the contact sheets.
4. Do not integrate: no catalog, assetModels, staging or layout edits. The integrator does that after all packs are merged.

## Acceptance
- /tmp/cuby-shots/furniture-tables-2/ with the shortlist sheet, the picked sheet at desktop and phone size, and report.md. Look at every image yourself.
- Every model has a verified credit; total size within budget; tsc and the existing tests still pass (you add only data and tools files).
