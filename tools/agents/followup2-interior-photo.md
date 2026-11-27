TASK=followup2-interior-photo. Read tools/agents/COMMON.md first and follow it.
Goal: every walk-mode spawn should look like a staged luxury listing photo. That means true blacks and punchy midtones
with windows a little hot; light that falls off from the openings, with modelled furniture; a composed 3/4 view across
the seating group with the focal fireplace or window whole and art on the main wall; pieces that sit on the rug with
weight; modern, varied furniture per home; warm oak all the way across the floor; and a crisp frame. This is the second
QA round. Round 1 (followup-interior-photo, merged) brightened the rooms, but mostly through global gain, so the frames
went milky and flat, and its spawn re-authoring left several views shooting over sofa backs. Fix causes, not symptoms.
Work in priority order (P1, P2, P3); if time runs out, list precisely what is left in the report.

Evidence: second-pass visual-QA captures /tmp/cuby-shots/qa2/<home>-interior.png (walk mode, 12:00, the home's first
walk view: 'great' in woodland-modern, aspen, la-rebuild and desert-1118, 'living' in desert-694). Exterior frames
<home>-{hero,hero-golden,night}.png are in the same folder. iPhone-13 frame 780x1328 px (390x664 CSS px), ?q=medium, shot
after ~20 accumulated frames. The bottom ~22% (y1040-1328) is covered by the chip row and dock. Coordinates below are in
those pixels; desert-694 = model/homes/desertOne.ts, desert-1118 = desertThree.ts. First-pass captures for comparison are
in /tmp/cuby-shots/qa/*-interior.png. The build was main 8c5f8ac (15:24 UTC), BEFORE kitchens-baths (it rewrote
kitchen.ts, catalog.ts and the lightmaps), clouds-marine, load-time and followup-ocean-clouds merged. Re-capture on your
own build first (recipe at the end) and drop anything that no longer reproduces. Where two reviewers reported the same
defect it is merged into one finding. Causes marked "verified" were checked in code on current main; line numbers are
approximate.

Parallel work: followup2-exterior-light owns the thin-window glass shader (materials.ts ~L575-600) and
windowEnvironment.ts, including the veiled, streaky view through the glass from inside. It also owns the night branch of
post.ts setLight and the exterior AO fade. editor-catalog is running and builds a catalog/thumbnail/drag-and-drop UI over
src/furniture, so keep furniture/catalog.ts edits small and additive. followup2-hud renames rooms and views in the
specs ('Master' to 'Primary'), so touch only poses and items there.

P1
1. (high) Milky, low-contrast interiors. Measured: Rec.709 luminance over y200-1030 has p1 = 45-66 in qa2, against 2-13
   in pass 1. p99 is only 213-227, and the median rose from ~80-100 to ~186-198. Things that should be black read as
   mid-grey:
   - firebox interiors: woodland x580 y730 = 62,53,48; la-rebuild x260 y710 = 61,53,50;
   - black mullions: woodland slider x192 y650 = 98,97,102; la-rebuild window frame x628 y560 = 77,80,87;
   - the desert-1118 lamp pole: x45 y800 = 81,73,69.
   Windows are barely hotter than the walls: la-rebuild glass x700 y560 = 230,228,217 against the wall at x500 y400 =
   198,191,183. Woodland's mean saturation fell from 0.145 to 0.087. Cause: round 1 raised the walls through global gain
   alone. Fix in live/src/engine/post.ts:
   - Use ToneMappingMode.NEUTRAL in walk mode (~L270 already maps 'neutral'). Or keep AGX and add a walk-mode grade:
     black point ~0.015-0.02, a mild S-curve and saturation ~1.15. Do it in one small fused Effect for phone cost
     (postprocessing's BrightnessContrastEffect / HueSaturationEffect show the maths).
   - Make the interior ExposureEffect meter exclude window pixels (e.g. clip above ~4x the median), so the glass can sit
     ~1.5 stops above the walls.
   - In updateAoIntensity (~L346-349), stop lerping indoor N8AO from 3.0 down to 1.85 at high sun; keep it at 2.6 or
     more.
   Keep white walls at ~200-235 (the round-1 target). Add a capture check (a python3 + PIL script under tools/, run in
   your verify) that fails interior frames unless p1 < 20 and p99 > 240.
2. (high) The lighting is a uniform ambient wash. Walls show no falloff from the openings: the aspen back wall, sampled
   down x300 from y200 to y720, stays at 198-201 luminance, and the woodland left wall along y350 is a flat 191-195. The
   ceiling is the brightest surface in the room: woodland ceiling y250 ~216 against walls of 191-198; aspen x700 y200 =
   222,214,207 against a back wall of 209,198,189; la-rebuild x500 y215 = 213,208,204 against 198,191,183. Furniture has
   almost no form shading: the woodland sofa back, sampled down x250, goes 199-217 and gets brighter toward the floor.
   Only woodland shows a sun patch (floor ~x400 y820). Causes (verified): in probes.ts:143 the ceiling fill lerps from
   1.28 to 1.85 with daylight while wallInt stays at 1.28 (round 1 overshot). In Engine.ts:262, floorBounce (an up-facing
   HemisphereLight with ground colour #fff1e2) runs at 0.7 * skyBrightness. Fix:
   - Cap the ceiling fill at or below the wall fill, so ceiling luminance lands at ~0.85-0.95x the walls that face the
     window.
   - Drop floorBounce to ~0.25-0.3.
   - For falloff and modelling, add inward-facing RectAreaLights sized to the windows and sliders of the current room
     (three RectAreaLight + addons RectAreaLightUniformsLib, MIT). Use a small reused pool of 2-3 on medium/high, driven
     by sky luminance; low keeps the probes. Lower the uniform probe fill by the same amount.
   - Confirm the baked lightmap is applied to wallInt and ceiling: inspect engine.lightmaps and each material's
     lightMap per home. If a home falls back, report it for the lightmaps owner instead of re-baking.
   Targets: walls fall off by >= ~15% across the room away from the glass, corners are darker, and sofas show form
   shading.
3. (high) la-rebuild 'great' spawn hugs a wall return. The view is laRebuild.ts:262, pos [6.50,E+1.55,-2.48], target
   [8.7,E+1.08,1.1], fov 70. In la-rebuild-interior.png:
   - a blank plaster plane fills x0-210 for the full frame height, ~27% of the width;
   - the fireplace is squeezed in beside it at x210-355;
   - the white sofa is a cropped blob at x520-780 y700-1100;
   - the back of the tan lounge chair (llounge, ~1.7 m away) fills x170-570 from y960 down into the UI bars;
   - the room's art (lart at 8.135,-2.32; laRebuild.ts:201) hangs on that same wall, just out of frame.
   Fix: move pos ~0.6 m off the adjoining wall along its normal and yaw 10-15 degrees, so the fireplace sits near the
   left third and lart comes into frame. Or back up past the lounge chair. Then tighten the existing asserting viewspot
   test (src/test/viewspots.ts walkViewFailures and viewspots.test.ts). Today it checks only lower-frustum rays within
   1 m and the focal object's centre. Add:
   - a full-frame ray grid that fails when one mesh within 1.0 m covers more than 12% of the frame;
   - a check that fails when the focal object's projected bounding box is cut by a frame edge, treating the phone's
     bottom 22% as off-frame;
   - a check that fails when one furniture item's back fills more than ~30% of the lower half of the usable frame.
   It must fail on today's la-rebuild 'great' and pass after your fix.
4. (medium) Spawns shoot over the backs of seating, so blank backs dominate the lower frame. The pieces are ~1.9-3 m
   away, not at the lens.
   - woodland 'great' (woodland.ts:256) looks over the back of the sofa, which fills x0-570 y800-1040; the armchair is
     cut at the right edge.
   - desert-1118 'great' (desertThree.ts:502): the armchair back and arm (~1.9 m away) cover x40-500 y810-1040 and
     continue under the UI.
   - aspen 'great' (aspen.ts:636): the fireplace is cut at x0-130 and the near armchair (chairL) fills x455-780
     y800-1050. The far armchair (chairR, aspen.ts:464, ~1.9 m from the coffee table) sits alone against the blank back
     wall at x340-460 y645-790, like a waiting room.
   desert-694 is fine; leave it. Fix: re-author these spots from the open side of each seating group, aimed across the
   sofa fronts, with the fireplace or main window whole and the focal group in the upper three quarters. Pull aspen's
   chairR in to ~0.6 m from the coffee table. Keep round 1's fixes: woodland's floor lamp stays off the firebox
   sightline, and qa-sweep's woodland 'kitchen' aim stays. The viewspot test from 3 must pass for every home. Tours are
   built from views: run the src/nav tests.
P2
5. (medium) Contact shadows are dots beside the legs, not under them.
   - aspen: around the coffee-table runners at ~x387 y825, x390 y863, x410 y900 and x527 y855; beside the far armchair
     foot at x350 y792; at the sofa leg at x550 y792.
   - desert-1118: x635 y1015, x692 y945 and x705 y895, offset beside the coffee table's slab legs, plus one at the sofa
     leg.
   - woodland: beside the sofa leg at x10-35 y980.
   Large pieces are weakly grounded. In desert-1118 the rug under the sofa's apron (x455-470 y830-870, ~144,118,90)
   matches the open rug (x720 y880, ~142,116,89). In aspen it is only ~12% darker under the apron (x690 y792 =
   166,140,116 against 189,164,136) and 12-15% darker under the coffee tables. Cause (verified):
   furniture/contactShadows.ts stores the first low vertex found in each 8x8 grid cell as a "foot" (~L93). The patches
   (~L100: 0.072 m, strength 0.36) land off-centre, several per leg. The whole-item footprint (~L98) is weak for legged
   items: 0.29, times 0.78 when AO is on (L15). Fix:
   - Cluster the low vertices per leg (connected cells) and centre one patch on each cluster's centroid, with a radius
     ~1.5x the leg width.
   - For elongated contacts (runners, slab legs), stamp an oriented capsule along the segment.
   - Raise the footprint to ~0.4-0.45 with a radial falloff, and keep strengthScale at 1 indoors.
   - In walk mode, raise N8AO aoRadius 0.48 -> ~0.8 and distanceFalloff 0.55 -> ~0.8 (post.ts ~L393-394), so aprons and
     table tops occlude what is under them.
6. (medium) The same off-white chesterfield and the same vignette in every home. sofaFinish (furniture/catalog.ts ~L256)
   clones the leather chesterfield scan with map = null, the palette fabric colour and roughness 0.55. Every home now
   has the same tufted settee with a scalloped apron and splayed legs, and it reads as smooth white plastic: the
   woodland back (x60-520 y880-1030) has a median of 210,203,198 with no seams or weave. The same model is in
   desert-694 (x400-780 y720-1000), desert-1118 (x80-500 y660-900), aspen (x555-780 y680-810) and la-rebuild (x520-780
   y700-1100). All five frames share the same X-frame coffee table with a white vase on a black tray and two books. The
   black-leather-and-oak lounge chair repeats in woodland, aspen (twice) and desert-1118. A tufted chesterfield clashes
   with clean modern Palisades homes. Fix:
   - Add a modern low-profile fabric sofa: a procedural boxy track-arm sofa with separate seat and back cushions in
     src/furniture/procedural. Use a CC0 model only if you delete equivalent files.
   - Material: MeshPhysicalMaterial with sheen 0.4, sheenRoughness 0.6, sheenColor from the palette, and the existing
     assets/tex/fabric_weave normal tiled at 6-8 repeats/m.
   - Choose the sofa, coffee table and armchair per home or palette from a seeded set.
   - Seed the coffee-table styling per home (tray and candle, bowl, branch vase, book stack), reusing the staging
     models.
   Register the new sofa as an ordinary furniture type or variant so editor-catalog's catalog picks it up.
7. (medium) No wall art in any spawn, and the rugs are flat. Pass 1 (qa/la-rebuild-interior.png, qa/desert-1118-interior
   .png) showed framed art. The art items still exist (laRebuild lart, desertThree living-art, woodland living-art), but
   the new spawns leave them out of frame or behind the camera. Blank walls dominate: the aspen back wall (x60-780
   y170-760), the desert-1118 right wall (x360-780 y150-780), the woodland left wall above the slider (x0-400 y100-470)
   and the la-rebuild wall above the door and window (x390-780 y200-440). Rugs are single flat colours, with a
   per-channel std of ~4-6 in aspen (x260-440 y860-1000), ~1.3-2.4 in desert-694 and ~4 in desert-1118. Fix:
   - Author or move art so each piece lands on the largest wall visible from its walk spawn, centred at ~1.5 m and ~2/3
     the width of the furniture below it: aspen on the back wall above chairR; desert-1118 on the right wall beside the
     window, above the coffee table; woodland on the left wall; la-rebuild by framing lart into the re-authored spawn.
     Verify each one by screenshot.
   - Give rugs a woven or wool albedo+normal tiled at ~1.5 m (reuse jute or fabric_weave), with a low-frequency
     pattern and a bound edge. A canvas-generated texture is fine; add no new files.
8. (medium) The oak floor turns cool at grazing angles. Near the camera it is warm (woodland x100 y1000 = 130,110,95;
   aspen x100 y1000 = 168,140,119). Farther away it goes neutral, lilac or periwinkle:
   - woodland in front of the fireplace (x650-700 y820-825) = 181-185,180-182,181-182;
   - la-rebuild between the rug and the entry wall (x420-650 y760-815) ~142,144,155, against brown near the camera
     (93,74,62) and neutral grey by the fireplace (147,145,148);
   - aspen through the doorway (x680-700 y665-668) = 173-183,160-171,155-166.
   (The blue lower part of the la-rebuild door sidelight, x535-552 y725-742, is plausible: it shows the shaded landing.)
   floorWood roughness is already 0.57 (materials.ts:630), so roughness is not the fix. Isolate the cause at the
   la-rebuild pose by toggling post.reflections (SSR, enabled by setInterior), engine.lightmaps and the room probes. Then:
   - lower the floorWood reflection fill (probes.ts:144, 1.12), or switch floorWood to MeshPhysicalMaterial with
     specularIntensity ~0.5 and a warm specularColor (#fff2e0);
   - box-project (parallax-correct) the room probe so the floor reflects local walls and windows, not open sky (the
     GLSL is in windowEnvironment.ts);
   - if SSR causes it, mask transparent and glass pixels out of the SSR hit buffer and fall back to the room probe;
   - make sure that part of the great-room floor samples the great-room probe and lightmap key.
P3
9. (medium) desert-694 kitchen (desert-694-interior.png, walk 'living'). The tapered wood range hood (x285-350
   y430-525) stops at the top of the tall pantry, with bare wall and the vault above it. The cooking run is a stub about
   one cooktop wide (x290-355 y600-645): krun is 1.5 m long including the fridge (desertOne.ts:386). The dome pendants
   hang too high: their shades end at ~y295-305 against an eye line at ~y490-540, roughly 1.3-1.5 m above the island
   (desertOne.ts:391-392, drop 1.3 from the vault). Cause (verified on current main, after kitchens-baths): the duct box
   is generic, but kitchen.ts:259 emits it only when uppers !== 'cabinets'. desertOne's krun sets uppers: 'cabinets', yet
   a 1.5 m run with a fridge leaves no room for any upper segment, so it gets neither uppers nor a duct. Fix:
   - emit the chimney whenever no upper segment is actually built (or set this run to uppers: 'none');
   - lengthen krun if the wall allows;
   - derive the pendant drop from ceilingAt so every shade bottom sits 0.75-0.85 m above the island top, generically, so
     woodland's drop 1.35 pendants are covered too.
10. (low) desert-1118 floor lamp reads as a bare black stick. In living-lamp (desertThree.ts:441) the pale drum shade
   (~x0-110 y535-660, partly off the left edge) samples at 196-198,186-188,175-176, the same as the wall behind it
   (193-194,183-185,173-174). Only the pole (x40-50 y660-1090) and the base read, behind the armchair. Fix: give
   m.lampShade (materials.ts:657) a darker inner/back side and thin darker trim rings at top and bottom, plus a slight
   warm backlit emissive tied to the practicals level. Or choose a shade tone at least 15% off the wall luminance.
   Optionally move the lamp to the open end of the sofa.
11. (low) The 3D frame is soft next to the crisp UI. Edges ramp over 4-7 px at 780 px width: the woodland slider jamb at
   y650 runs 179 to 101 across x184-192. Mean horizontal gradient energy dropped from 2.71 to 1.33 (woodland-night),
   1.76 to 0.65 (aspen-night), 2.28 to 1.15 (la-night) and 2.01 to 1.54 (la-hero-golden). Part of that is noise going
   away. (The desert-694-interior comparison is invalid: the pose differs between passes.) Causes (verified):
   - post.ts:287 adds an FXAA pass whenever smaa && samples > 0, on top of 4x MSAA;
   - AccumulatePass averages jittered frames (~+-0.5 px Halton);
   - medium caps DPR at 1.5, so the 390x664 canvas renders at ~585x996 and is upscaled to the 2x screen.
   Fix:
   - Skip FXAA when MSAA is 4 or more, or run it only while accumulation n < 2.
   - While the camera is still and accumulation runs, render at full device DPR (up to 2) so the converged frame is
     supersampled. Never raise the cost of moving frames, and measure memory on phone medium.
   - Add a mild CAS pass (port AMD FidelityFX CAS, MIT, as a postprocessing Effect) at ~0.2 after the upscale.
   - Log the drawing-buffer size in the harness to rule out the adaptive dprScale.
   Round 1 added FXAA against foliage stipple, so check that night canopies do not break into ~2 px clusters again.
Lean on: three addons (RectAreaLight, RectAreaLightUniformsLib), postprocessing Effects, three-mesh-bvh for the viewspot
rays, and the existing CC0 textures and staging models. No new packages. The artifact is near its 512-file cap (~491
files in live/public): add no files unless you delete others.
Out of scope: the glass shader, window probe and veiled view through glass (followup2-exterior-light); night and exterior
lighting; landscape (followup2-site-ground); UI, room label and room/view names (followup2-hud); catalog UI, thumbnails,
drag-and-drop and furnish-room (editor-catalog, running); lightmap bake (lightmaps; report fallbacks); tour path
generation; photo mode. Keep phone low within ~10% of today's fps and draw calls.

Verify. Build, then capture before (an untouched build of main) and after into /tmp/cuby-shots/$TASK/{before,after}/
for all five homes: first walk view and kitchen at 12:00 on phone --q medium and desktop --q high, plus hero-golden and
night (for 11) and --q low --phone for the budget numbers. Recipe (save as /tmp/cuby-shots/$TASK/acts.py; it snaps
exposure and waits for 20 accumulated frames; software GL runs at 0.1-0.5 fps):
```python
# acts.py <home> <outdir> [steps]  ->  --actions JSON for tools/view.cjs (it awaits async evals)
import json, sys
H, O = sys.argv[1], sys.argv[2]
steps = (sys.argv[3] if len(sys.argv) > 3 else 'interior,kitchen,golden,night').split(',')
S = ('(async()=>{const e=engine;await new Promise(r=>requestAnimationFrame(r));e.settleExposure();'
     'for(let i=0;i<240&&e.post.accum&&e.post.accum.n<20;i++)await new Promise(r=>setTimeout(r,500));'
     'return e.post.accum?e.post.accum.n:-1})()')
W = 'engine.spec.views.find(v=>v.mode==="walk")'
V = lambda q, f='engine.spec.views[0]': 'engine.nav.jumpTo(engine.spec.views.find(v=>%s)??%s,{immediate:true})' % (q, f)
STEP = {'interior': ('engine.setHour(12); ' + V('v.mode==="walk"', W), 9000),
        'kitchen': ('engine.setHour(12); ' + V('v.id==="kitchen"', W), 9000),
        'golden': ('engine.setHour(17.5); ' + V('false'), 7000), 'night': ('engine.setHour(21); ' + V('false'), 8000)}
A = []
for s in steps:
    js, ms = STEP[s]
    A += [{'eval': js + '; 1'}, {'wait': ms}, {'shot': f'{O}/{H}-{s}-moving.png'}, {'eval': S}, {'shot': f'{O}/{H}-{s}.png'}]
print(json.dumps(A))
```
```bash
cd live && npx tsc -b && npx vite build --outDir /tmp/cuby-dist/$TASK --emptyOutDir
O=/tmp/cuby-shots/$TASK/after; mkdir -p $O
for H in woodland-modern aspen la-rebuild desert-694 desert-1118; do
  xvfb-run -a -s "-screen 0 1600x1000x24" node ../tools/view.cjs --dist /tmp/cuby-dist/$TASK --home $H --view hero \
    --phone --q medium --settle 8000 --fps 300 --json $O/$H.json --actions "$(python3 /tmp/cuby-shots/$TASK/acts.py $H $O)"
done
```
Re-sample every value quoted above (python3 + PIL, 5x5 means, luminance percentiles over y200-1030) and report
before/after:
- p1, p99 and median; fireboxes and mullions < ~25; windows vs walls;
- wall falloff across the room; ceiling/wall ratio; sofa form shading;
- floor hue near vs far;
- rug std; contact darkening under aprons and legs;
- gradient energy and edge ramp width.
Look at every image yourself. Run gemini-qa on each interior ("does this look like a professional real-estate listing
photo of a staged luxury living room? what looks CG or unstaged?") and fix what it rightly flags. Run npx vitest run
src/engine src/builder src/furniture src/nav src/test; regenerate only the goldens you intend to change (furniture,
materials) and list them.
