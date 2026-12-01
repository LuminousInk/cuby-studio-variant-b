# Shared spec for the furniture upgrade (all furniture-* tasks read this first, after tools/agents/COMMON.md)

Owner's words: "Biggggg furniture upgrade ... use references from professionally designed interior rooms and somewhat mirror those." Earlier: "The
couches look like roblox furniture. It should look as good as Shapespark." Several agents work in parallel, each owning ONE category, so we do not
collide. You only DELIVER A PACK; a later integrator merges all packs, writes the catalog entries and populates the homes. Do NOT edit
live/src/furniture/assetModels.json, modelCredits.json, catalog.ts, staging*.ts, or any layout file.

## What a pack is
- Files: live/public/assets/models/<key>.json (+ `<key>-lod50.json`), the same packed-glTF-with-inline-buffers format the app already loads
  (read live/src/engine/models.ts and an existing model such as coffee_table_round_01.json; find the script that packed them and reuse it).
  Keys must be prefixed with your task's short prefix (given in your brief) so names never collide.
- Manifest: live/src/furniture/packs/<task>.json, an array of entries:
  { key, type (catalog type name or a new one), styles[] (which of: california-modern, mountain-modern, desert-modern, modern-farmhouse,
    palisades-coastal, universal), rooms[] (living, dining, kitchen, primary, bedroom, bath, office, entry, terrace, garden),
    size [w,d,h] metres (true bounding box after normalising), front ("+z" or "-z"), tris, tris50, textureMax, kb, kb50,
    credit: { title, author, license ("CC0" or "CC BY 4.0"), source (URL), uid } , notes }.
- Credit text for every model is mandatory; the integrator copies it into the in-app credits.
- A contact sheet of your picks (and the rejected shortlist) in /tmp/cuby-shots/<task>/ and docs/furniture/<task>.md (table: key, type, styles,
  size, tris, textures, kb, licence, source, why chosen).

## Sourcing rules
- Only CC0 or CC BY 4.0, verified from the primary page (Sketchfab model page or API field `license`). Never NC, ND, GPL, "Standard"/editorial,
  royalty-free-with-restrictions or unclear terms. If unsure, drop it.
- Poly Haven (CC0, https://api.polyhaven.com/assets?t=models&c=furniture and other categories), Khronos glTF sample assets (CC0 where stated), and
  Sketchfab CC models fetched through Objaverse (see Variant A's tools/fetch_objaverse.py, READ ONLY at /home/user/luminousink/5686g/studio, never modify it).
  Public Sketchfab search API needs no token: https://api.sketchfab.com/v3/search?type=models&downloadable=true&license=by&sort_by=-likeCount&q=...
  (also license=cc0). Keep originals OUTSIDE the repo in /home/user/furniture-raw/<task>/ (never commit raw files).
- Quality bar: believable photoreal archviz or photoscan assets in a warm modern California / Palisades taste. Shortlist 6-10 per category,
  render each in a neutral studio view (three.js harness in tools/ or Blender Eevee/Cycles preview), cut to the best, judge by eye and with
  tools/gemini-qa.mjs (it often 429s; then rely on your own judgement). Reject toy-looking, faceted, flat-coloured or over-glossy models.
  Reference rooms (docs/interiors/*.md and live/src/furniture/recipes/*.json, produced by parallel research) say which shapes and finishes
  professional designers use for each style: read them if they exist when you start, and again before you finish.

## Processing budgets (per model unless stated)
- Normalise: metres, origin on the floor at the footprint centre, +y up, the front axis stated in the manifest, one sensible material per fabric/wood/metal.
- Triangles: hero pieces <= 45k, others <= 15k, small props <= 6k. `-lod50` at 40-50 percent triangles, textures halved.
- Textures: base colour + normal + packed occlusion/roughness/metal; 2048 only for hero seating and beds, 1024 for the rest, 512 for small props; WebP;
  geometry meshopt-compressed. Remove hidden faces and interiors; merge duplicate materials.
- Category size budget is in your brief; never exceed it. Rooms stream their furniture lazily (existing behaviour), keep it that way.
- Shading: fabrics use sheen, leather clearcoat, wood/stone a micro-normal; correct sRGB; no emissive leaks.

## CPU etiquette (the box has 4 cores and many agents)
- Run Blender and screenshot or SwiftShader batches under `flock /home/user/wt/night/cpu-heavy.lock <command>` and keep each batch under 10 minutes;
  `nice -n 10`, at most 3 threads. Do not run vitest or a full build more than once per hour; the runner gates your merge anyway.

## Constraints
- Artifact only: no network at runtime, no WASM, no deploys, no pushes. Public build must not gain LA Rebuild data.
- Never use a model you cannot verify the licence of. If nothing good exists for a type, say so in your doc; do not fill with junk.
- Report in /tmp/cuby-shots/<task>/report.md: what you delivered, what you rejected and why, total KB, and anything the integrator must know.
