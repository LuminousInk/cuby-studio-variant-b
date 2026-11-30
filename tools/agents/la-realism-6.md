TASK=la-realism-6. Read tools/agents/COMMON.md first and follow it.

## Context
LA Rebuild (REAL CLIENT). v37 is live: per-style staging (la-staging-5) + light balance (la-light-5) + the 512-spp
re-bake (la-bake-qa-5, report /tmp/cuby-shots/la-bake-qa-5/report.md, sheets and blind reviews in the same folder,
measurements in final-lighting.csv). Styles now read 5/5 for gemini-3-flash-preview on every tier. Realism is the gap:

| reviewer | desktop high | iPhone-13 medium | iPhone-13 low |
| --- | --- | --- | --- |
| gemini-3-flash-preview | 7.2 | 6.0 | 6.3 |
| gemini-3.5-flash (strongest responding) | 6.3 | **4.3** | 6.3 |
| gemini-3.1-flash-lite | 7.1 (5/5) | 6.1 (1/5) | 6.1 (1/5) |

Clients see this on a PHONE first, so phone medium is the gate that matters. The reviewers agree on what makes it read
as CG (reviews/review-medium-gemini-3.5-flash.md is the clearest):
1. Weak or missing contact shadows under bed bases, table and chair legs, stools, so pieces float.
2. Flat bounce, especially phone portrait frames where the grey ceiling takes up the top third.
3. Surfaces too smooth and synthetic: no micro-normal or roughness variation on plaster, wood or fabric.
4. Razor-sharp CG edges on casework, counters, tabletops and bed frames, with no bevel to catch a highlight.
5. The window backdrop is a flat, high-contrast plate that doesn't match the room's exposure or colour. The great-room
   desktop window still shows the repeating gravel pattern (the terrain's close-range detail; see window-isolation.jpg).
My own review of the final sheets adds these:
6. Master-suite NIGHT: a blown-out white vertical streak on the drape/wall left of the window in California Modern,
   Japandi, MCM and Coastal (high-golden-night.jpg). The bedside practical has no falloff cap on nearby surfaces.
7. Great-room GOLDEN: sun patches on the floor are hard, flat white wedges that look like paper cut-outs (Japandi,
   Coastal, Warm Minimal). They need penumbra and a highlight shoulder: ~0.93–0.97 with texture, not a flat 1.0.
8. Phone medium: ceilings read flat grey and dull, the bottom of dining frames is crushed, and the Warm Minimal kitchen
   is dark. Measured gate misses: sofa contact (Coastal on all tiers, Warm Minimal on phone), desktop window std 5/20
   (guest-bedroom panes about 0.088), and dark Japandi/MCM shower recesses.
Deferred from la-staging-5: textile sheen (velvet, bouclé) and the leather clearcoat for the MCM lounge.

## Do (LA-gated: other homes must stay pixel-identical, or explain any diff)
1. Grounding: contact occlusion for every leg, foot, plinth and base (per-leg soft discs, a dark gap line under bed
   plinths and sofa skirts, rug-on-floor edge darkening). Make it visible at phone size without halos. Measure the
   luminance ratio at contact vs 30 cm away for sofa, bed, dining chair and stool in every style: contact ≤ 0.55× its
   surroundings. Sofa contact ≤ 0.30 sRGB in all 5 styles, on all 3 tiers.
2. Material micro-detail: detail normal and roughness variation on plaster (subtle trowel), wood (grain and per-board
   variation), fabrics (weave visible at desktop 1:1 and soft at phone), and stone/counters. Add sheen on velvet/bouclé
   and a light clearcoat on leather. Reuse existing textures where possible; at most +3 files.
3. Edge bevels: 3–6 mm chamfer or round with smooth normals on casework doors and fronts, counters and waterfall
   edges, tabletops, bed frames, nightstands and stools. Prefer three's RoundedBoxGeometry (examples/jsm, MIT) or a
   bevel-normal shader trick where the geometry cost is too high. Keep phone low/medium draw calls within +5% and
   triangles within +15% of main.
4. Window backdrop: match the exterior's exposure and white balance to the interior at each preset. Add slight
   atmospheric haze and depth falloff on the far hills, a faint Fresnel interior reflection on the glass, and visible
   mullion depth. Kill the close-range gravel repetition in the LA great-room view (distance fade, a decomposed-granite
   or planted foreground, or re-placed planting); do not flatten the ground. Window gate on every tier and in the guest
   bedroom: std ≥ 0.10, p02 ≤ 0.45, blue sky.
5. Night: cap practicals on nearby surfaces (inverse-square with a near clamp, or move or shade the light). Shades
   should glow and walls should hold warm pools with no surface clipped to white except the bulb or shade itself.
6. Golden: soft sun-patch penumbra (contact-hardening or a wider PCF/PCSS on the LA sun only), with floor texture
   visible inside the patch.
7. Phone medium composition and tone: the ceiling should be 0.3–0.7 EV darker than the window walls (not flat grey and
   not darker than that). Lift crushed lower thirds and the Warm Minimal kitchen. Re-check the bath recesses
   (Japandi/MCM).
8. If any of this changes geometry that the lightmaps cover, re-bake the affected LA styles with the la-bake-qa-5
   settings (+0 files, LA lightmaps ≤ 6.5 MB) so the signature still matches for every style. The 17 shipped-daylight
   lightmap tests must stay green; do not weaken them.

## Acceptance
- Final sheets: desktop high 1600x1000, iPhone-13 q=medium portrait, and q=low portrait. 5 styles x 6 rooms day, plus
  golden and night for the great room and primary suite, with a before/after row. Add 100% crops of contact, an edge
  bevel, fabric and the window for each style. Look at every image yourself.
- Blind Gemini review of the unlabelled final sheets, same prompt as polish-4, with gemini-3-flash-preview,
  gemini-3.5-flash and gemini-3.1-flash-lite (report exact ids, numbers and top complaints). Targets: 5/5 styles for
  flash-preview and 3.5-flash on every tier (no regression). Realism ≥ 7.5 desktop and ≥ 6.8 phone medium for
  flash-preview; ≥ 6.8 desktop and ≥ 5.8 phone medium for 3.5-flash.
- Report the measured gates per style and room (CSV): window, contact, ceiling, sun patch, plaster, night clipping.
- Artifact < 300 files; tsc, lightmaps, la-rebuild-styles, viewspots and materials golden suites green (regenerate only
  intended goldens and list them). Woodland Modern / Aspen great-room controls pixel-identical or explained.
