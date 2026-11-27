TASK=decor-art. Read tools/agents/COMMON.md first and follow it.
Goal: rooms dressed like a staged luxury listing. Today rooms have the main pieces but feel empty and generic, and
wall art is placeholder.
Lean on: Poly Haven CC0 models (decor: ceramic vases/bowls, books, candles, trays, baskets, cushions/throws if
available, kitchen items — cutting boards, bowls, kettles, bottles; bath — towels, soap dispensers, plants; potted
plants) via assets-pipeline (fetch.mjs `models` + pack.mjs; ≤ 400 KB each packed, ≤ 15 MB total; see how f_* models
are mapped in src/furniture/assetModels.json + fitted in src/furniture/catalog.ts); and REAL ART: public-domain
paintings from the Art Institute of Chicago open API (api.artic.edu, CC0 images via IIIF, `is_public_domain=true`) —
pick ~24 calm landscapes/abstracts/modern works that suit Californian modern interiors, download at ~800 px, webp,
credit title/artist/AIC id in CREDITS.md; the `art` furniture type should show these in thin oak/black frames with
proper aspect ratios (seeded per item).
Do: a dressing pass per room kind (living: coffee-table books, tray, vase, throw on sofa, cushions; kitchen: bowl of
lemons, cutting board, kettle, stools tucked; dining: centrepiece; bedroom: throw at bed foot, bedside books + lamp;
bath: towels, plant; office: desk lamp, books) driven by rules in code (reuse src/layout templates/solver or snap.ts
so items sit on surfaces, never float or intersect), applied to every home (including aspen). Keep lint budgets
(src/test/lint-budget.json) from getting worse.
Verify walk views for every home (phone low + desktop high), gemini-qa "does this look like a staged listing?".
