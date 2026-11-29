TASK=la-rebuild-polish-4. Read tools/agents/COMMON.md first and follow it.

## Context
LA Rebuild (REAL CLIENT project). polish-3 (report tools/agents/la-rebuild-polish-3-report.md, shots
/tmp/cuby-shots/la-rebuild-polish-3/high/*.jpg and low/*.jpg) fixed the blotchy bakes, but the interiors still read as
"3D render", not as listing photography. Gemini blind: 3/5 styles (California Modern <-> Warm Minimal swapped), realism
4.8 desktop / 4.4 phone. Look at /tmp/cuby-shots/la-rebuild-polish-3/high/california-modern-great.jpg and
warm-minimal-organic-master.jpg next to the Cycles panorama live/public/assets/presentation/la-rebuild-pano-great.webp.
What is visibly wrong (in priority order):
1. LENS: authored interior views use vertical FOV 57–66° (landscape) and up to 104° (portrait bath), pitched 10–15°
   down from 1.55–1.60 m. Result: stretched furniture at frame edges, converging verticals, "security-camera" look.
2. LIGHT: daytime rooms are evenly lit like an overcast box. No direct sun patches on floors/walls/furniture, little
   falloff from windows to the back of the room, walls read flat grey (CA Modern great room is grey-green where the
   Cycles panorama is warm white).
3. WINDOWS: the exterior seen through windows is low-detail (blurry terrain, cardboard neighbour house). Real interior
   photos expose the room and let windows run bright (about +1.5–2 EV), which also hides exterior detail.
4. REPETITION: beds, nightstands, bath vanity/toilet/tub, and several chairs are the SAME geometry in all five styles;
   only colours change. The bath view still leads with the toilet.
5. CA Modern vs Warm Minimal palettes overlap (both beige/oak/olive accents).
6. Artifacts: Warm Minimal primary-suite throw clips through the footboard; rug borders show bright green/stripe edges
   (z-fight or wrong material) in CA Modern living; dark smear on the left pillar in CA Modern great room.

## Do
1. Photographic camera for authored interior views (keep free walk/orbit unchanged):
   - Level camera (pitch 0 ±2°) with vertical lens shift (projection-matrix shift / setViewOffset) instead of pitching
     down, so verticals stay vertical. Eye height 1.20–1.40 m.
   - Landscape: vertical FOV about 46–54° (≈ 24 mm full-frame equivalent at 16:10). Portrait phone: keep the horizontal
     FOV at about 60–70° and re-aim/re-position so each room still reads (re-author portrait poses; no 104° shots).
   - Re-author LA views great/kitchen/dining/master/bedroom/bath/vanity/galley as listing shots: two-point perspective,
     shoot from a corner or doorway towards the light, foreground anchor, no toilet as the hero of the bath (vanity +
     mirror + shower/tub). Implement the lens-shift support generically in the view spec/Navigator so other homes can
     opt in later; do NOT change other homes' views in this task. Update viewspot tests/goldens for LA only.
2. Sunlight and contrast (day + golden): real direct sun through the windows — sharp-edged sun patches on floor and
   walls, sun on furniture — either baked direct sun in the per-style lightmaps (sun direction per bake, matching the
   engine sun) plus real-time shadowed sun on movable pieces, or a real-time interior sun shadow frustum; pick what fits
   the budgets and keeps build/buy edits correct. Deeper falloff from windows to room backs, darker undersides, real
   contact shadows. Match wall white point and mid-tones to the Cycles panorama at a matched view (report mean wall
   colour ΔE before/after). Keep night working.
3. Windows: interior exposure with bright windows (exposure metering on interior surfaces, controlled highlight
   roll-off/bloom on window openings, no clipping banding), so views out read as bright daylight. Also make sure the
   exterior LOD/texture near windows is the high one when inside.
4. Per-style signature pieces (real geometry differences, not just colour), reusing/extending
   live/src/furniture/procedural/*.ts and bundled Poly Haven CC0 models (live/public/assets/models, modelLods.json):
   - Beds/headboards: CA Modern cane-panel light oak; Japandi low platform ash; MCM walnut with tapered legs and slatted
     headboard; Coastal white slipcovered or rattan; Warm Minimal rounded upholstered boucle/plaster.
   - Baths: per-style vanity (floating oak slab / ash with vessel sink / walnut credenza / white shaker beadboard /
     plaster or tadelakt), tile (zellige, terrazzo, sage stack-bond, white or sea-glass subway, tadelakt), fixture finish
     (brass / matte black / brass / polished nickel / aged bronze), mirror shape. Walk-in shower glass for at least 2.
   - Dining chairs, bar stools, nightstands and table lamps distinct per style.
   - Higher-fidelity silhouettes for the most visible procedural pieces (armchairs, dining chairs, stools): rounded
     cushions, tapered legs, seams/piping. Budget: at most +6 files total for this task (pack new models into as few
     GLBs as possible; CSP blocks WASM so no Draco/meshopt/KTX2 decoders), +8 MB max.
5. CA Modern vs Warm Minimal: CA Modern = bright warm-white walls, light white oak, lush greenery (potted olive tree,
   bird of paradise, fiddle leaf), cane/rattan, terracotta + olive, indoor-outdoor feel. Warm Minimal = tonal
   mushroom/greige limewash, darker smoked oak or walnut, no saturated colour, no green plants (dried branches only),
   sculptural boucle curves, travertine. Adjust palettes/pieces until a blind reviewer separates them.
6. Fix the artifacts in item 6 above.

## Acceptance
- Before/after contact sheets (desktop high 1600x1000 and phone low portrait, 5 styles x 6 rooms), and a side-by-side
  of the live great room vs the Cycles panorama at a matched view.
- Gemini blind review of the unlabelled AFTER sheets with the SAME prompt as polish-3, using BOTH gemini-3.1-flash-lite
  (continuity) and the strongest Gemini model the key can access (report the exact model ids): 5/5 styles identified,
  realism >= 7/10 desktop and >= 6/10 phone. Report exact numbers per model.
- Phone low/medium draw calls within +10% of main; artifact stays under 300 files; tsc + relevant vitest suites green;
  other homes' goldens unchanged.
