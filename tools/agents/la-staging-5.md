TASK=la-staging-5. Read tools/agents/COMMON.md first and follow it.

## Context
LA Rebuild (REAL CLIENT). A five-lens expert review of polish-4, with every finding adversarially verified, is in
tools/agents/la-rebuild-review-5.json (fields: lens, id, severity, observation, evidence, root_cause, fix, verdict,
verifier_note, corrected_fix). Where `corrected_fix` exists it SUPERSEDES `fix`. Shots: /tmp/cuby-shots/la-rebuild-polish-4/.
The stager's verdict: only MCM and Coastal read instantly; California Modern, Japandi and Warm Minimal share one kit
(pale oak, camel sofa, plain jute rugs, the same reeded peninsula + plaster hood, identical bedding and props), so blind
reviewers swap them. The 3D artist's verdict: the shell, casework and scanned CC0 props hold up; the procedural SOFT
GOODS break the photo read (open-ended U-sweep bedding with no foot drape, one basket-weave albedo on every fabric,
crowned-box upholstery, zero-thickness drapes).

A parallel task (la-light-5) owns lighting, tone, shaders, AO and the QA harness. A later task re-bakes the lightmaps
after both of you merge — so your furniture changes WILL invalidate the current per-style bakes (the runtime falls back
to live lighting); that is expected. Do NOT run bakes or edit lightmap files, Engine/post/lightmaps/probes code.
You own: live/src/model/homes/laRebuildStyles.ts, laRebuild.ts (views/poses, recipes), live/src/furniture/**,
materials/textures for LA soft goods, art, props, rugs, bath staging.

## Your findings (handle every one; report each as fixed / partly / deferred with reason)
- interior-design: all 11 (ca-no-signature, plain-rugs-phone-carrier, japandi-reads-midcentury, shared-kitchen-kit,
  identical-bedding, warm-minimal-murky, art-curation, bath-unstaged, mcm-drifts-to-ca, identical-props, drapes-high-wide)
- 3d-art: bedding-construction, textile-albedo-leather, procedural-upholstery-form, bath-finish-shading,
  window-treatments, fireplace-flame-blades, rug-pattern-pile, veneer-repetition
- phone: portrait-stations-reauthor (incl. the verifier's walk-spawn/authored-pose fix and per style x view x
  {390x664, 1600x1000} test), coastal-rug-stripe-mottle (texture-stripe route)

## Key requirements
1. Each of the five styles must be unmistakable at PHONE size from the great room alone: a signature rug, signature
   hero seating, signature lighting, palette and props per style, and a per-style kitchen kit (peninsula/island front,
   hood, counter props) and per-style bed dressing. Japandi must not use Danish mid-century hero pieces. Warm Minimal
   should be warm and desirable, not murky.
2. Soft goods built properly: duvet with foot drape and thickness, real pillows (not a bolster), throws with drape, sofa
   and armchair cushions with welts/seams/sag, drapes with thickness hung high and wide, shades with folds. Per-fabric
   albedo/normal/roughness (linen, bouclé, wool, cotton percale, velvet/leather) — at most +5 new texture files total.
3. Baths staged like a listing (towels, plant, stool/tray, art), tile finishes with correct scale, grout and roughness.
4. Art curation per the finding; no print repeated in a room; pendants not crossing art in the dining view.
5. Portrait phone poses re-authored for the frame clients actually see (no empty bottom third, hero pieces in frame,
   no cropped toilet) — keep the polish-4 lens rules (level, lensShift, 60–70° hFOV).
6. Keep triangle/draw budgets: phone low/medium draw calls within +10% of main.

## Acceptance
Before/after sheets (desktop high 1600x1000 and phone portrait at q=medium iPhone-13 and q=low) for 5 styles x 6 rooms
(live lighting is fine since the bake is stale); a blind Gemini test of the unlabelled AFTER sheets with the same prompt
as polish-4, both gemini-3.1-flash-lite and the strongest model that responds — target 5/5 styles on desktop AND phone;
artifact < 300 files; tsc + la-rebuild-styles, viewspots, materials golden suites green (regenerate only intended ones).
