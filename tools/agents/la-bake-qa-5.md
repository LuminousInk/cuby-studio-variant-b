TASK=la-bake-qa-5. Read tools/agents/COMMON.md first and follow it.

## Context
LA Rebuild (REAL CLIENT). Two passes just merged from the verified review tools/agents/la-rebuild-review-5.json:
- la-light-5 (report /tmp/cuby-shots/la-light-5/report.md): runtime light balance, multiplicative glazing, Listing tone
  curve, AO/contact grounding, night practicals, golden at 16° / day at 35°, low-tier still refinement. It COMMITTED
  the next-bake settings without running them: 512 spp per preset (adaptive min 64), 1.5x sky diffuse, 1.5x indirect
  sun, 10% desaturation, albedo/normal-guided OIDN instead of the Gaussian passes (texels within 8 px of chart edges
  unfiltered), 22 texels/m, 3 px padding, linked 35° day / 16° golden presets, and **irradianceScale 0.75 for
  California Modern and 1.0 for the other four styles**, environmentBlend 0.88. Deferred to this bake: flute/slat chart
  consolidation and higher trim texel density (UV repack), trim/baseboard transport, bath tile bake noise.
- la-staging-5 (report under /tmp/cuby-shots/la-staging-5/): new per-style furniture, soft goods, rugs, kitchens, bed
  dressing, bath staging, art, and re-authored portrait poses. Its geometry changes made the current LA bakes STALE
  (runtime falls back to live lighting).

## Do
1. Re-bake all five LA styles (day + golden) with la-light-5's committed settings against la-staging-5's furniture,
   including the deferred items (chart consolidation for flutes/slats, trim texel density). Reuse the 10 atlas file
   names + uv.bin + manifest (+0 files); total LA lightmaps ≤ 6.5 MB. Verify the runtime picks the bakes up (signature
   match) for every style, and that build/buy edits still fall back and undo restores.
2. Recalibrate with the new bakes: re-check la-light-5's numeric gates per style and room — window std ≥ 0.10 and p2 ≤
   0.45 with blue sky; sun patch ≥ +2 EV and ≥ 0.92 sRGB where a patch is in frame; ceiling ≥ 0.3 EV darker than window
   walls; contact under sofa ≤ 0.30; plaster 235–245 sRGB in lit areas. Tune runtime only where needed (LA-gated).
3. Check the bath (la-light-5 made it moody: dark grey tile, dark ceiling) reads as a bright, clean listing bath; check
   night reads as warm lamp pools rather than a muddy dark room. Fix if not.
4. Regenerate the style-picker sprite live/public/assets/la-styles.webp (finding phone/stale-style-thumbnails: 3360x420,
   five tiles in LA_REBUILD_STYLES order, from final great-room captures) and add that step to the capture script.
5. Fix any remaining defect you see in the final captures (clipping, z-fighting, floating, bad crops).

## Acceptance
- GATE: main currently has 17 failing tests in live/src/engine/lightmaps.test.ts ("shipped daylight atlases" — listed in
  /home/user/wt/night/la-staging-5.fails) because the LA bakes are stale after la-staging-5. They are NOT on the known-
  failures list: your re-bake must make all of them pass (do not weaken or skip the tests).
- The package is at 294 files after la-staging-5 (three new texture packs); stay < 300, +0 files from this task.
- la-staging-5's blind results (live lighting): gemini-3-flash-preview 5/5 on desktop high, phone medium and phone low;
  flash-lite 1/5, 2/5, 3/5 (CA Modern <-> Warm Minimal still swapped by flash-lite). Do not regress the 5/5.
- Final sheets: desktop high 1600x1000, iPhone-13 q=medium portrait (primary phone gate), q=low portrait (floor) — 5
  styles x 6 rooms day; golden + night for the great room and primary suite. Look at every image yourself.
- Blind Gemini review of the unlabelled final sheets, same prompt as polish-4, with gemini-3.1-flash-lite AND the
  strongest model that responds (report ids): target 5/5 styles on desktop and phone, realism ≥ 7 desktop, ≥ 6 phone.
  Report exact numbers and the reviewers' top remaining complaints.
- Phone low/medium draw calls within +10% of main; artifact < 300 files; tsc + lightmaps, la-rebuild-styles, viewspots,
  materials golden suites green; other homes unchanged.
