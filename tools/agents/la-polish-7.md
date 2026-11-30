TASK=la-polish-7. Read tools/agents/COMMON.md first and follow it.

## Context
LA Rebuild (REAL CLIENT). v38 is live: la-realism-6 plus la-contact-6b. A blind 9-judge panel (3 tiers x photographer /
rendering-TD / listing-agent lenses, randomized sides) preferred v38 over v37 by 240 votes to 141 and on every tier.
The data, with win=+1 meaning v38 won and new_issues meaning issues on the v38 side, is in
tools/agents/la-v38b-ab-panel.json. The earlier v37-vs-la-realism-6 panel is in tools/agents/la-v38-ab-panel.json.
Captures of v38 are in /tmp/cuby-shots/la-contact-6b/release/{high,medium,low}; reuse that harness.

Where v38 still loses or draws, as issue mentions on the v38 side (out of 450 votes):
- Guest bedroom (lost 6–32): the window view is grey- or green-tinted, murky or hazy, and reads as a flat green ground
  plane. Wall sun wedge. The bed base floats.
- contact-weak: 150 mentions (v37 had 29). la-contact-6b fixed the black dots (145 → 5) but overshot. Dining chairs,
  bar stools, bed legs and the bed base hover. Reviewers want a tight, soft-edged occlusion at the contact point inside
  a faint broader pool, never a black dot or halo. Small props get a grey square decal (the plate on the dining table);
  remove contact decals from tabletop props.
- window-flat-plate (99) and washed-out-or-hazy (64): every exterior reads as a painted backdrop (low-poly mountain,
  blocky grey house, white "snow" ribbon, flat ground). The la-realism-6 haze made it greyer. Great and great-golden
  views (10 and 9 mentions).
- ceiling-dull (50): flat grey-brown ceilings, darker than the walls, with no bounce gradient from sunlit floors or
  windows, filling the top third of phone frames.
- Night great room (lost 21–24): an unsourced hard elliptical light pool on the ceiling (the floor-lamp uplight). Some
  frames have a hot pool on the rug by the armchair and a clipped floor-lamp shade. Walls and kitchen are muddy.
- Night windows are flat black plates. Real night interiors show faint reflections of the lit room and lamps in the
  glass.
- Golden: great-room sun patches are still hard, near-clipped polygons with stair-stepped shadow-map edges and no warm
  bounce onto walls or ceiling. The golden primary bedroom looks identical to daylight, with no warm low light at all.
- A specular hotspot on the kitchen counter by the small window. A crescent halo on the round bath-mirror rim.
KEEP what v38 won on: no black contact dots, clear shower glass, the bath (45–0), master night (35–10), kitchen
(35–5), dining (27–10), no clipped highlights, no window ripple or pixelated patch.

## Do (runtime and engine only; LA-gated, other homes pixel-identical)
1. Window exterior realism, the biggest lever.
   - Remove the la-realism-6 haze/tint that greys the panes. Glass is clear low-iron with only a faint Fresnel.
   - Replace the far exterior seen through windows with a photographic backplate: a CC0 HDRI or panorama of coastal
     Southern California chaparral hills and sky, e.g. from Poly Haven. Verify the license on the primary page and
     record it in the report.
   - Composite it behind the near-field real geometry (terrace, planting, neighbouring house), exposure- and
     white-balance-matched per preset (day, golden, night) and parallax-correct enough that it doesn't swim when you
     walk.
   - Keep within +2 files and ≤ 1.5 MB on phone tiers. Fix the guest-bedroom view first.
2. Contacts, the middle ground. Add a tight 1–3 cm soft occlusion line at each support plus a faint pool.
   - Darkest contact pixel 0.45–0.65× the floor 30 cm away; visible median ≤ 0.80×.
   - No rings, no offset slabs, no decals under tabletop props.
   - The bed base and bed legs must read as touching the floor/rug.
3. Ceilings: add a soft bounce gradient from sunlit floor/rug and windows (LA-only; probe or analytic). The ceiling sits
   0.2–0.6 EV below the window walls with a visible gradient, never a flat slab darker than every wall.
4. Night:
   - Make the floor-lamp uplight a soft, broad wash with no hard ellipse.
   - No clipped shade; no hot pool on the rug.
   - Walls hold warm, legible mid-tones.
   - Add faint interior reflections in night glass (planar or probe reflection, a few percent, tier-scaled; cheap on
     phone).
5. Golden: soft penumbra on LA sun patches (wider filter or a blurred shadow-map/PCSS tier-scaled, no stair steps), a
   highlight shoulder so patches aren't flat white, and warm bounce from the patch onto nearby walls and ceiling. Make
   the golden primary bedroom read warm and low-sun, for example warm sky and fill tint when the sun doesn't enter,
   without changing the bake.
6. Fix the kitchen-counter hotspot and the round bath-mirror rim halo.

## Acceptance
- The same 150 captures per tier with the same harness and settle loop, plus before/after sheets vs v38, and 100%
  crops of each fix (window per room, contacts, ceiling, night lamp and glass, golden patch, mirror).
- Numeric gates in a CSV: contact band, ceiling EV band and gradient present, night shade/hotspot p99 ≤ 0.80, window
  std ≥ 0.10 / p02 ≤ 0.45 / blue sky, golden patch core 0.90–0.97 with texture.
- Blind pairwise vs v38 with tools/qa/make-ab-pairs.py and tools/gemini-ab.mjs as far as the Gemini quota allows (try
  gemini-3.1-flash-lite too; report vote counts honestly). The final publish gate is a 9-judge blind panel that the
  orchestrator runs on your captures: aim to beat v38 on every tier and in the guest bedroom.
- Artifact < 300 files; tsc and the lightmaps, la-rebuild-styles, viewspots and materials golden suites green.
  Woodland Modern / Aspen controls pixel-identical. Phone draw calls within +5%, triangles within +10%.
