TASK=furniture-hires-1. Read tools/agents/COMMON.md first. The owner: "Maybe furniture does most of the job. Pull in hi-res, well-textured models and
populate with that. The couches look like roblox furniture. It should look as good as Shapespark."

## Facts
- Models live in live/public/assets/models/*.json (packed glTF with inline buffers, see live/src/engine/models.ts, live/src/furniture/assetModels.json,
  modelCredits.json, catalog.ts, modelPlacement.ts, staging*.ts). The two sofas are tiny: sofa_linen.json 755 KB, sofa_beige.json 571 KB; textures
  were squeezed to fit a 30 MB texture budget. Several trees/props already ship `-full` and `-lod50` variants (reuse that mechanism).
- Existing sources are Sketchfab CC BY 4.0 (credited in modelCredits.json), Poly Haven CC0 and Khronos sample assets. Variant A (the checkout at
  /home/user/luminousink/5686g/studio, READ ONLY, never modify) has tools/objaverse.json and tools/fetch_objaverse.py: it fetched Sketchfab CC models
  through Objaverse (Hugging Face) by uid without a Sketchfab token. Reuse that approach (read the script, rewrite it in our tools/ folder).
- Poly Haven furniture is mostly vintage/rustic (only Sofa_01, sofa_02, sofa_03 and a few modern chairs and tables), so do not rely on it for the sofas.
- Artifact limits: a version can hold 511 files and 256 MB, one publish carries at most 64 MB and 255 entries; today it is 298 files and 115 MB.
  Budget: at most +45 MB and +30 files for new furniture (meshopt-compressed geometry, WebP textures). Desktop speed matters (the owner's PC struggles):
  heavy meshes must have a `-lod50` variant used on the medium and low tiers and for far/small views, and rooms stream their furniture lazily.

## Do
1. AUDIT. Render a contact sheet (tools/shot.cjs or the view harness, one clean angle per piece on a neutral floor) of every furniture key in
   assetModels.json at desktop and phone size; list triangles, texture sizes and bytes per model; mark the ones that look cheap (flat colour, no
   normal or fabric detail, faceted silhouettes, plastic-looking leather and linen). Save docs/furniture-audit.md with the table and the sheet.
2. SOURCE. Replace or add, only CC0 or CC BY 4.0 (never NC, ND, GPL, "Standard" Sketchfab licences or unclear terms; record uid, title, author,
   licence, URL in modelCredits.json and the in-app credits):
   a. Re-fetch the FULL-RESOLUTION originals of the models we already use (sofa_linen, sofa_beige, bed_*, bench, lounge chair, nightstand, bar stool,
      dining chair and table) via Objaverse by uid, and re-process them with enough triangles and 2K textures for the hero pieces.
   b. Find better modern pieces for the weak categories (sofas and sectionals, armchairs, beds with bedding, dining chairs, rugs, floor and table
      lamps, sideboards, TV console, plants, art) using the public Sketchfab search API (no token: type=models, downloadable=true, license by cc /
      cc0, sort by likes, staff picks first) and take only uids that exist in Objaverse. Prefer realistic photoscan or high-end archviz quality in a
      warm modern / Californian style. Shortlist five candidates per weak category, render them, and pick by eye (Gemini QA: tools/gemini-qa.mjs).
   c. Khronos glTF sample assets with sheen (GlamVelvetSofa, SheenChair) are acceptable CC0 references for fabric shading.
3. PROCESS (Blender via bpy is available; follow tools/stills for how it is used; CPU only, `nice`, at most 3 threads). For each pick: unit scale and
   pivot on the floor, front axis as catalog.ts expects, merge duplicate materials, remove hidden geometry, decimate to budget (hero pieces <= 45k
   tris, others <= 15k, small props <= 6k), textures: base colour, normal, and a packed occlusion-roughness-metal at 2048 for sofas, beds, armchairs
   and 1024 for the rest, WebP, meshopt geometry, plus a `-lod50` variant at 40-50 percent triangles and 512-1024 textures.
4. SHADING. Fabric and leather must read as real: MeshPhysicalMaterial sheen for linen and velvet, clearcoat for leather, tiled micro-normal where the
   source has none, correct sRGB/linear, no emissive leaks. Contact shadows and baked AO stay on. Check the materials under golden sun, midday and the
   interior lightmap probes.
5. POPULATE. Update the catalog (footprints from the true bounding boxes, front axis, snap rules), then re-run the layout lint and relayout tools
   (tools/relayout.mjs, tools/layoutfix.mjs) until every home passes with no overlaps, no blocked doors and no clipping. Use the better pieces in every
   public home and in the LA Rebuild private home (private data stays out of the public build). Add rugs under seating groups, lamps, throws and
   plants where the staging code allows. Keep style variety (not the same sofa in every room).
6. VERIFY. Before/after contact sheets of each home's great room, kitchen and primary bedroom at desktop and phone size under day and golden light.
   Run tools/qa/perf-layers.cjs and perf-stages.cjs before and after on the integrated tier (ratios): furniture must not add more than 8 percent to
   the interior frame; phone draw calls and memory must stay within +10 percent. Report load size per home.

## Constraints
- Artifact only: no network at runtime, no WASM, no deploys, no pushes. Do not touch groundMaterial/post/quality (desktop-perf-2) or the new UI work
  (shapespark-parity-1) beyond trivial imports.
- Never modify the Variant A checkout. Never use a model whose licence you cannot verify.
- If a candidate looks worse than what we have, keep what we have and say so.

## Acceptance
- /tmp/cuby-shots/furniture-hires-1/: audit sheet, candidate sheets, before/after for every home (desktop and phone), perf table, size table.
  Look at every image; the sofas must no longer look like toy blocks (soft cushion silhouettes, seams, fabric weave, believable leather).
- modelCredits.json and the in-app credits list every new model; tsc, vitest, build green; layout lint clean for all homes; artifact stays within budget.
