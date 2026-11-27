TASK=interiors. Read tools/agents/COMMON.md first and follow it.

Goal: interiors that read like a Shapespark/V-Ray walkthrough instead of a game: grounded furniture, rich PBR materials,
soft reflections and believable daylight. Art-director (Gemini) critique of the current great room: furniture has no
contact shadows and floats; the leather sofa looks like matte plastic; rugs are flat decals with no thickness; hard
CG edges; the wood floor doesn't reflect the bright sliding doors; overall flat lighting.

Lean on open source:
- `0beqz/realism-effects` (MIT; SSR, SSGI, TRAA, motion blur for pmndrs `postprocessing`) and/or
  `0beqz/screen-space-reflections`: if they work with three r187 + postprocessing 6.39 use them; they are unmaintained,
  so you may vendor the needed source into `live/src/vendor/<name>/` with its LICENSE and patch it (no npm install).
  Use SSR (floors, glossy surfaces) on the high tier only; consider a cheap SSGI/contact-AO setting for medium.
- `N8python/n8ao` (already used): tune for crisp contact shadows (smaller radius pass / `aoRadius` per mode) indoors.
- `0beqz/enhance-shader-lighting` (MIT) ideas for lightmap/envmap contrast on MeshStandardMaterial, if useful.
- CC0 textures from Poly Haven / ambientCG via the existing pipeline (assets-pipeline/fetch.mjs `tex` mode → webp in
  live/public/assets/tex/; see how existing PBR textures are registered in src/engine/materials.ts `pbr(...)`):
  leather (sofa/chairs), linen/boucle fabric (beds, cushions), oak/walnut wood (furniture), rug weave, brushed metal,
  marble/terrazzo already exist — reuse. Budget: ≤ 1024 px webp, total added ≤ 8 MB.

Do:
1. Furniture materials (src/furniture/: procedural modules + FurnMats in materials) get real texture sets with proper
   roughness/normal; the Poly Haven models keep their own materials but get envMap/probe lighting consistent with rooms.
2. Rugs get 8-12 mm thickness with a soft edge; beds/sofas get small edge bevels or normal-mapped seams where cheap.
3. Contact grounding: indoor AO tuned so every piece of furniture sits on the floor (check legs, sofa bases, beds).
4. Floor reflections: SSR on high tier; on low/medium at least a roughness map + probe-matched env reflections
   (src/engine/probes.ts) so windows reflect softly in floors.
5. Interior daylight: check exposure/tone mapping indoors (Engine exposure logic for walk mode) so window light feels
   bright and interiors aren't grey; no blown-out windows.
Keep phone low tier within ~10% of current fps/draw calls.

Verify on woodland-modern (great, kitchen, primary walk views), aspen (great, master, lower suite) and la-rebuild,
phone low + desktop high, before/after screenshots side by side, and gemini-qa asking "do these interiors look
photoreal? what still looks CG?" — iterate on its top findings. Regenerate only goldens you intentionally change
(materials-*.json, furniture-*.json) and list them.
