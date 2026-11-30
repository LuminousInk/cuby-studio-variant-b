TASK=la-contact-6b. Read tools/agents/COMMON.md first and follow it.

## Context
LA Rebuild (REAL CLIENT). Published is v37 (la-bake-qa-5). Main also has la-realism-6 (v38, report
/tmp/cuby-shots/la-realism-6/report.md), which was NOT published because it reads worse. A blind A/B panel compared v37 and
v38 on all 150 frames per tier: 9 Claude judges (3 tiers x photographer / rendering-TD / listing-agent lenses), randomized
sides. The full unblinded data is in tools/agents/la-v38-ab-panel.json.

- v37 won 364 of 450 votes and v38 won 79. By tier, v38 won 49/150 on desktop high, 20/150 on phone medium and 10/150
  on phone low. By view it lost everywhere except the bath (won 25/45, from clearer shower glass); master night was
  21/45.
- The cause is the new LA listing contact shadows in live/src/furniture/contactShadows.ts (per-leg strength 0.94,
  skirt 0.91, plinth 0.85, rug patch 0.63). Judges tagged "contact-too-dark" on v38 381 times, against 33 on v37:
  - black dots or halos under every chair, stool, coffee-table, nightstand and bed leg
  - hard black slabs offset under bed bases, read as a drop shadow
  - a black wedge or band under the shower tray
  - a crushed black wedge under the kitchen island toe-kick
  - black bands at rug edges
  - a rectangular dark box past the curved Warm Minimal rug
  My own brief caused this: its gates ("contact ≤ 0.55× surroundings", "sofa contact ≤ 0.30 sRGB") rewarded darkness.
  Those gates are replaced below.
- v38 night great rooms are underexposed. The floor lamp "looks switched off", with the floor near black on low. The
  near-surface clamp fixed the bedside streak but killed the lamp throw.
- v38 made the round bath-mirror rim look brighter and more aliased.
What v38 improved, per the same panel (issue mentions v37 → v38):
- contact-weak 115 → 7
- ceiling-dull 80 → 29
- texture noise or repetition 68 → 17
- light artifacts 71 → 26 (the night streak)
- sun-patch-hard 36 → 19
- window-blown 20 → 4
- material-plastic 19 → 9
- window ripple/moire and the pixelated checker patch, now gone
- tinted shower glass 36 → 3
KEEP all of these.

## Do
1. Rework LA listing contact shadows into a physically plausible, graded occlusion:
   - A tight, soft core directly under each support plus a broader, faint pool. No disc with a visible rim. Darkness
     scales with support size and closeness: a 2 cm chair leg gets a barely visible soft smudge, while a sofa or bed
     plinth gets a narrow dark line fading over 5–15 cm.
   - Nothing reads black. The darkest contact pixel must be ≥ 0.40× the floor/rug luminance 30 cm away, and the visible
     contact ≤ 0.85× (so pieces don't float).
   - The radial profile is monotonic and smooth: no ring or step.
   - Shadows sit directly under the object, never as an offset slab. Fit beds, shower trays and island toe-kicks to
     their real footprint.
   - Rug edges get only a subtle pile-edge darkening. The Warm Minimal curved rug must not cast a rectangle.
   - Keep v38's fix for floating beds and stools ("contact-weak").
   - Use screen-space AO, if that is better, on tiers that can afford it.
2. Night: restore lamp throw so floor and table lamps visibly pool light onto the floor, rug, curtain and seating. Keep
   the near-surface clamp only for the 10–20 cm right next to the shade, so the bedside streak stays fixed: hotspot p99
   ≤ 0.80, and no surface other than the shade/bulb clipped. Great-room and master night must be at least as bright as
   v37 in the lamp-lit floor/seating region (median luma ≥ v37's) while corners stay dark.
3. Bath mirror rim: no bright aliased rim; give it real frame shading.
4. Do not regress anything in the "KEEP" list. Other homes must stay pixel-identical (LA-gated).
5. Build a pairwise Gemini judge, tools/gemini-ab.mjs, using the same request pattern as tools/gemini-qa.mjs (the key is
   proxy-injected; never read or print it). It shows one A|B pair image and asks which side looks more like a real
   photograph of a real room, plus why, as JSON. Use tools/qa/make-ab-pairs.py to make blind pairs.

## Acceptance
- Captures: the same 150 views per tier as la-realism-6 (desktop high 1600x1000, iPhone-13 q=medium portrait, q=low
  portrait), via the same QA harness and settle loop.
- Blind pairwise vs v37 (/tmp/cuby-shots/la-bake-qa-5/final) and vs v38 (/tmp/cuby-shots/la-realism-6/release), with
  make-ab-pairs.py (lens "photo") and gemini-ab.mjs. Use gemini-3-flash-preview, plus gemini-3.5-flash when it
  responds. Targets: the new build is preferred over v37 in ≥ 65% of pairs on EVERY tier, and over v38 in ≥ 80%. Report
  the per-tier and per-view win counts and the worst-losing views, with reasons.
- Numeric gates per style/room (CSV), across contact pairs for sofa, bed, dining chair, stool, coffee table, nightstand,
  shower tray and island:
  - contact min ≥ 0.40× and visible ≤ 0.85× its 30 cm sample
  - night lamp-region median ≥ v37's, and night hotspot p99 ≤ 0.80
  - window/plaster/ceiling gates no worse than v38
- 100% crops for each style: chair legs, bed base, island toe-kick, shower tray, rug edge and night lamp pool, as
  before/after (v37 / v38 / new).
- The absolute polish-4 Gemini review on the unlabelled sheets keeps 5/5 styles for flash-preview on every tier.
- Artifact < 300 files; tsc, lightmaps, la-rebuild-styles, viewspots and materials golden suites green. Woodland Modern /
  Aspen controls pixel-identical. Phone draw calls within +5% of main.
