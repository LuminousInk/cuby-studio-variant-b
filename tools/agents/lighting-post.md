TASK=lighting-post. Read tools/agents/COMMON.md first and follow it.
Goal: cinematic, magazine-quality light at every time of day.
Lean on: Ameobea/three-good-godrays (MIT, installed `three-good-godrays`) — volumetric sun shafts through windows
indoors and through trees outdoors (high tier only; check its postprocessing integration with our EffectComposer in
src/engine/post.ts); pmndrs/postprocessing built-ins: LUT3DEffect colour grading (create 2-3 subtle looks in code —
"Natural", "Golden", "Editorial" — no external LUT files needed, or CC0 .cube files if you find properly licensed ones),
ToneMapping adaptive/auto exposure for indoor↔outdoor transitions, Bloom tuned for window highlights and night lamps,
ChromaticAberration/Noise only if subtle; plus lighting design:
- Night & dusk: warm interior light pools (existing light pool in Engine), emissive lamp shades, landscape lighting
  (path bollards, tree uplights, step lights, pool/hot-tub glow on Aspen), window glow visible from outside.
- Day: indoor bounce feel (sky light from windows), exposure balanced so windows aren't blown out.
- Add a "Look" choice in the design/light panel (white-on-glass UI) if it fits naturally.
Keep quality tiers: low gets a cheap grade only. Verify hero/aerial/great at 7, 12, 17.5, 19.5, 22 h on 2 homes,
phone low + desktop high; gemini-qa on the golden-hour and night shots.
