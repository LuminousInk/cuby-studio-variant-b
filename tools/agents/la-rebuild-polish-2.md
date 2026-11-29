TASK=la-rebuild-polish-2. Read tools/agents/COMMON.md first and follow it.

## Context
LA Rebuild (a REAL CLIENT project) now has five clearly different interior styles after la-rebuild-polish-1 (report:
tools/agents/la-rebuild-polish-1-report.md; before/after sheets /tmp/cuby-shots/la-rebuild-polish-1/*.jpg). What is
still wrong: every LA interior looks WASHED OUT and FLAT — milky low-contrast frames, furniture not grounded, no
believable light falloff. Gemini scored realism 2–3/10 and could not name California Modern. The realism target is our
own Blender Cycles panoramas of the same house: live/public/assets/presentation/la-rebuild-pano-great.webp and
-pano-kitchen.webp (open them) — the real-time view should read like those.

Root cause to fix first: LA Rebuild deliberately keeps LIVE fill lighting (no baked indirect light) because the five
styles swap furniture (see lighting-parity in git log and live/src/engine/lightmaps.ts; LA's lightmap manifest
covers only the shell). Every other home gets Cycles-baked fill + furniture occlusion.

## Work, in priority order
1. Per-style Cycles bakes for LA Rebuild: extend tools/bake-lightmaps.py / bake-lightmaps.cjs and the lightmap
   manifest/signature so LA Rebuild ships one atlas set PER INTERIOR STYLE (day + golden; furniture of that style
   included as occluders/receivers like the other homes), selected at runtime from the active style; when the user edits
   furniture (build/buy) the signature mismatch falls back to live lighting seamlessly as it does for other homes.
   Budget: at most +10 files and +3 MB for the LA bakes (size the atlases accordingly, LA is one level).
2. Exposure/contrast/white balance for LA interiors: remove the milky haze (check tone mapping, exposure metering,
   room exposure EV bias, the IBL chroma clamp added for the blue-cast fix, and any fog/haze or bloom applying
   indoors), real contact shadows under furniture, light falloff from windows. Compare side by side against the Cycles
   panoramas at matched camera positions (great room, kitchen) until they read alike. Verify other homes' interiors
   did not regress (Woodland Modern great room, Modern Farmhouse great room before/after).
3. Camera regressions: the bath view now frames a toilet and a blank wall with a strange floating object near the
   ceiling (see /tmp/cuby-shots/la-rebuild-polish-1/phone-before-after.jpg, Bath column) — reframe to a listing-quality
   bath shot (vanity + mirror + shower/tub), fix the floating object. Re-check closet and garage views.
4. California Modern identity (the one style Gemini could not recognise): warm white oak, travertine/limestone, linen
   and boucle, olive and terracotta accents, organic oak or travertine coffee table, rattan/cane accents, sculptural
   plaster lighting, large-scale abstract art, olive trees in pots — make it unmistakable.
5. All remaining P2 findings in tools/agents/la-rebuild-polish-findings.json (skip ones polish-1 already fixed or
   refuted; list each id in your report as fixed / already fixed / refuted / deferred with reason).

## Acceptance
- 5-style x principal-rooms contact sheet (desktop high 1600x1000 and phone low) BEFORE/AFTER, plus side-by-side of
  the live great room and kitchen vs the Cycles panoramas at matched views.
- Gemini on the unlabelled AFTER sheet: identifies all 5 styles; realism >= 6/10 (report the exact scores).
- Phone low/medium draw calls within +10% of main; artifact file count stays under 300.
- tsc clean; la-rebuild-styles, viewspots, lightmaps, buildbuy, brochure, materials golden suites green; goldens
  regenerated only where intended.
