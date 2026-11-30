TASK=la-light-5. Read tools/agents/COMMON.md first and follow it.

## Context
LA Rebuild (REAL CLIENT). A five-lens expert review of polish-4, with every finding adversarially verified, is in
tools/agents/la-rebuild-review-5.json (fields: lens, id, severity, observation, evidence, root_cause, fix, verdict,
verifier_note, corrected_fix). Where `corrected_fix` exists it SUPERSEDES `fix`. Shots it refers to:
/tmp/cuby-shots/la-rebuild-polish-4/. Reports of earlier passes: tools/agents/la-rebuild-polish-{3,4}-report.md.
The verdict: the interiors read as CG mainly because of LIGHT BALANCE and TONE, not models. Baked fill is ~6–11x the live
sun (overcast box, invisible sun patches); the additive "daylight veil" makes every window frosted glass; AgX base + a
near-identity LUT squeezes frames into 0.14–0.86 sRGB; N8AO is suppressed ~75% on floors/rugs so furniture floats; night
is inverted; the golden preset uses the wrong sun elevation.

A parallel task (la-staging-5) owns furniture, textiles, styling, art and ALL camera poses. A later task re-bakes the
lightmaps. So in THIS task: runtime/engine/shader/QA-harness work only. Do NOT change LA lightmap images or uv.bin, do
not run bakes, do not edit view poses in laRebuild.ts or furniture/styling code.

## Your findings (handle every one; report each as fixed / partly / deferred with reason)
- photo-lighting: window-veil-fog, fill-to-sun-ratio, tonal-range-compressed, sun-patch-framing (solve via sun
  azimuth/hour/elevation of the presets, not camera moves), floating-furniture, night-practicals-inverted,
  practicals-and-trim-day, bath-bake-patchwork (runtime side only; see bake script item below)
- engine-rootcause: all 8 (indirect-inflation-kills-sun, additive-daylight-veil, floating-furniture-ao-mask,
  golden-preset-35deg, bake-filters-atlas-waste, unoccluded-probe-specular, high-tier-mirror-no-probe, agx-base-look-flat)
- phone: low-tier-no-still-refinement, bath-task-light-ceiling-hotspot, low-tier-reflections-mirror,
  compose-for-visible-rect (QA part: make q=medium on an iPhone-13 context the primary phone gate, keep q=low as the
  floor sheet)
- 3d-art: mirror-reflection-resolution, baseboard-metal-strip

## Key requirements
1. Runtime rebalance (LA only, gated so other homes are pixel-identical): fill down ~1.5 EV, exposure up to compensate
   (weighted by lightmap strength as the verifier specified), RectArea/floorBounce/probe/task-light scaled to match;
   irradianceScale in the LA manifest is a runtime field you may change. Acceptance numbers from fill-to-sun-ratio:
   sun-on vs sun-off patch ≥ +2 EV linear, patch ≥ 0.92 sRGB, ceiling ≥ 0.3 EV darker than window walls, floor under
   sofa ≤ 0.30. Remove the additive veil (or multiplicative only); window region std ≥ 0.10, p2 ≤ 0.45, blue sky.
2. LA "Listing" tone: code-generated LUT/curve (no new file): midtone S-curve, explicit white point (plaster 235–245
   sRGB, sunlit/whites reach 0.95+), shadow accents ~0.03–0.08, luminance-preserving saturation ~1.06.
3. Grounding: per-variant baked AO mask scale (≤ 0.25 on floors/rugs), rounded-rect contact shadows, AO on phone low
   when settled (progressive), accumulation/supersampling for low-tier stills within phone budgets.
4. Golden preset: fix the elevation spec bug in code. Bake script (tools/bake-lightmaps.py / .browser.js): commit the
   corrected settings for the NEXT bake — 512 spp day+golden, sky/sun-indirect gains per fill-to-sun-ratio, remove or
   reduce the 0.72/0.28 desaturation to ≤ 0.1, guided/joint-bilateral filter instead of the 91% Gaussian, golden at the
   corrected elevation — but do not run it. Document in the report the exact irradianceScale the re-bake must use.
5. Night: lampshades glow, pools of light from practicals, walls darker than shades.
6. QA harness: settle loop before capture (shadows/probes ready) on every tier, as the verifier specified.

## Acceptance
Before/after sheets (desktop high 1600x1000; phone medium iPhone-13 portrait primary; phone low floor) for 5 styles x
6 rooms day, plus golden and night great room; the numeric checks above reported per view; other homes'
woodland-modern / modern-farmhouse great room pixel-identical (or explain); phone low/medium draw calls within +10%;
artifact < 300 files, +0 files; tsc + relevant vitest green.
