TASK=la-rebuild-polish-3. Read tools/agents/COMMON.md first and follow it.

## Context
LA Rebuild (REAL CLIENT project) now has per-style Cycles bakes (la-rebuild-polish-2; report
tools/agents/la-rebuild-polish-2-report.md, sheets /tmp/cuby-shots/la-rebuild-polish-2/*.jpg). Desktop realism went
2–3 -> 5.6/10, phone only 4/10, and only 3/5 styles were identified in the final blind review. Remaining problems,
visible in /tmp/cuby-shots/la-rebuild-polish-2/desktop-before-after.jpg (After rows):
- BLOTCHY, cloud-like low-frequency patches on walls and ceilings (e.g. California Modern dining + kitchen, Warm
  Minimal living/kitchen/dining) — the LA bakes used only 32–64 samples per pass; OIDN smears the noise into blotches.
- Corners where walls meet floor/ceiling are muddy dark grey ("uniform AO") instead of light-bounced.
- Surfaces read flat: wood, stone, plaster and upholstery lack micro normal/roughness detail and specular variation.
- Hard low-poly edges on furniture (chair legs, counter edges) — no bevels.
- Phone low tier looks much worse than desktop high.

## Do
1. Re-bake all five LA styles (day + golden) at production quality: >= 512 samples per pass (or adaptive sampling
   with a low noise threshold), enough light bounces (>= 6 diffuse), denoise with albedo+normal guiding passes, and an
   atlas resolution that gives >= ~20 texels/m on walls (dilate chart borders to avoid seams). Budget: LA bakes may grow
   to at most 6 MB total and +0 new files (reuse the existing per-style file names). Verify no blotches at 100% crop.
   If bake time is long, run styles one after another in the background and keep working on items 2–4 meanwhile.
2. Corner/contact shading: make sure the bake carries proper AO/bounce and the real-time SSAO/N8AO (where enabled) is
   not double-darkening baked corners (attenuate SSAO on lightmapped surfaces).
3. Material micro-detail for LA's per-style materials: tileable normal + roughness maps for wood floors/veneers,
   travertine/marble/limestone, plaster walls, linen/boucle/leather (reuse the textures already bundled in
   live/public/assets/tex/*.bin and the wall-finishes atlas; add at most 4 new texture files). Correct texel density.
4. Bevels: add small bevels / rounded edges to procedural furniture and counter/cabinet edges used by LA (shared
   procedural builders in live/src/furniture/procedural/*.ts) at negligible triangle cost; check other homes still pass
   their golden snapshots (regenerate only intended ones).
5. Phone low tier: find why it looks much worse than desktop (lightmap resolution variant? missing tone mapping or
   probes on low?) and close the gap within the phone budget.
6. Style recognition: run the blind Gemini test again; for any style it misnames, strengthen that style's signature
   pieces and palette (see la-rebuild-polish-findings.json and the polish-2 report).

## Acceptance
Before/after 5-style contact sheets (desktop high + phone low) and 100% crops of a previously blotchy wall; Gemini
blind test: 5/5 styles identified, realism >= 7/10 desktop and >= 6/10 phone (report exact numbers); phone low/medium
draw calls within +10%; artifact under 300 files; tsc + relevant vitest suites green.
