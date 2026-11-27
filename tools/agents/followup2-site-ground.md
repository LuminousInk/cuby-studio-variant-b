TASK=followup2-site-ground. Read tools/agents/COMMON.md first and follow it.
Goal: the land must read as a real Pacific Palisades hillside lot, from the first frame of every home to the aerials.
That means turf or planting with fine detail all the way to the lens, dense even lawns, dark olive chaparral ridges with
a broken skyline that hazes out with distance, a bluff above the beach, a street and believable neighbours, paths that
look laid rather than drawn, and an ocean with irregular chop. This is the second QA round: followup-site-landscape and
followup-site-context (merged) built the bluff, scrub, neighbours and street, and some of that has regressed or reads
as CG. Fix causes, not symptoms. Work in priority order (P1, P2, P3); if time runs out, list precisely what is left in
the report.

Evidence: second-pass visual-QA captures /tmp/cuby-shots/qa2/<home>-{hero,hero-golden,aerial,interior,night}.png
(hero = the opening view right after load at the home's default hour; hero-golden = 17.5 h from spec.views[0]; aerial =
the 'aerial' view at 17.5 h; night = 21:00 from spec.views[0]; desert-694 and desert-1118 have no 'hero' id, so their
views[0] is 'front'). iPhone-13 frame 780x1328 px (390x664 CSS px), ?q=medium, shot after 16-20 accumulated frames;
coordinates below are in those pixels; desert-694 = model/homes/desertOne.ts, desert-1118 = desertThree.ts. First-pass
captures for comparison are in /tmp/cuby-shots/qa/. The build was main 8c5f8ac (15:24 UTC), BEFORE clouds-marine,
load-time and followup-ocean-clouds merged (they touched ocean.ts, groundMaterial.ts and vegetation.ts). Re-capture on
your own build first (recipe at the end) and drop anything that no longer reproduces. Where two reviewers reported the
same defect it is merged into one finding. Causes marked "verified" were checked in code on current main; line numbers
are approximate.

Parallel work: followup2-exterior-light owns lighting (moon, sky fill, far shadow map, foliage shading, bollards, glass)
and may add a small uniform hook in groundMaterial.ts for night or sky fill. Keep your Engine.ts edits to
terrain/lawn/scrub construction.

P1
1. (high, regression) Aspen's opening view (Walk-out) has no foreground. Evidence: aspen-hero.png,
   aspen-hero-golden.png and aspen-night.png, against /tmp/cuby-shots/qa/aspen-hero-golden.png. In pass 1 the
   foreground was flat mown lawn and the house filled the width. Now:
   - A thin lawn strip ends at ~y790. The bottom ~40% (y790-1328) is a smeared, low-frequency soil/turf blend with pale
     wispy streaks (~y770-830 and y1000-1100). The whole of x0-780 y740-1100 is soft brown, olive and sage blotches with
     almost no fine texture.
   - Flat horizontal shrub "pads" float on it like lily pads: two stacked at x485-655 y915-1035, one at x0-120
     y845-895 and a small one at x25-85 y745-770. Only the horizontal crown card of the scrub impostor shows; the side
     cards have no visible volume.
   - There are no grass blades or clumps anywhere. The house is smaller (x120-700) and further away.
   Causes (verified):
   (a) Navigator.fitView() (nav/Navigator.ts ~L203-240), with fitHouseInPortrait, pulls the camera back along the view
       ray from the spec position [-13,2.2,36] (aspen.ts:632) onto the wild slope. coastalSite.exteriorForegrounds()
       (~L77) hard-codes a 0.67-1.4x pullback for the lawn, clump and scrub exclusions, so the real fitted position is
       not covered.
   (b) scrub.ts instanceScrub() (~L47), documented for "distant colonies" (three crossed sides and a low crown card),
       is placed near the lens.
   (c) The groundMaterial.ts detail term fades by 1 - smoothstep(9, 25, eyeDistance) (~L223). What remains is noise
       at 0.059, 0.133 and 0.34 cycles/m plus straw at p*0.44, so only the big blobs survive at tens of metres.
   Fix:
   (a) Fit the house by widening the FOV (capped) or raising the camera on the same ray, not by pulling back onto the
       slope. Alternatively, move the fit into one shared pure function that both Navigator and exteriorForegrounds()
       use, so the exclusions cover the actual fitted pose (unit-test it). fitView also pulls back views with id
       'front' or 'aerial', and buildTour uses it: check those too.
   (b) Reject instanceScrub instances within ~35 m of any orbit camera (authored and fitted) and use the 3D coastal.ts
       shrub batches there. Fade the crown card by view angle, alpha *= smoothstep(0.45, 0.8, abs(dot(viewDir, up))),
       so it shows only from above.
   (c) Extend the lawn mask, or a planted groundcover bed, under the Walk-out foreground. Add a distance-band
       macro-detail layer: straw and soil at ~p*0.09 and p*0.02, plus a mid-frequency normal at reduced strength,
       persisting to ~150 m. Use hex or stochastic tiling to hide repeats: port Inigo Quilez's "texture repetition"
       technique or Mikkelsen's practical hex-tiling, both short GLSL. Extend the detail falloff to 40-60 m at half
       strength. Near the lens, blend in a ~0.5 m-tiling soil/turf detail albedo+normal by camera distance (reuse
       coastal_turf, forest_ground, desert_ground or grass; no new files).
   Target: pass-1 framing (house fills the width), with turf or planting and fine texture all the way to the lens, and
   no flat pads.
2. (high) The hill behind Aspen reads as a lichen mound. In aspen-hero.png, -hero-golden.png and -night.png a large
   smooth hill fills y405-640 across the full width, directly behind the house. Its surface is a camouflage of white,
   sage and rust blotches at ~5-20 m scale, with no shrubs and no gullies. Its skyline is a smooth curve with only a
   couple of low bumps (~x200-250, x380). It has about the lawn's contrast and no aerial haze, and at night it is still
   readable: aspen-night x0-780 y420-640 has a mean of (29,39,37) with patches up to (51,64,64), ~2x the sky above it
   (11,25,42). In pass 1 the same hill was plain tan, so the camo is new. The same pastel banding shows on the far
   hillside through the windows in la-rebuild-interior and desert-1118-interior. Real Santa Monica Mountains slopes are
   dark olive chaparral with a broken, bushy skyline that hazes out with distance. Cause (verified): coastalSite.ts
   coastalHeight() ridge term, height += 137 * smooth(r, 140, 630) * mountainSide * folded (~L61-64), rises close
   behind the lot, and groundMaterial uses the same patch palette at every distance. Fix:
   - Push the ridge out, e.g. smooth(r, 260, 900), keeping each home's terrain distinct and the coastal sightline open.
   - Beyond ~120 m, switch to a chaparral palette (~#4a5236 / #6d7462, ~70% cover) with 30-80 m patches.
   - Darken gullies from terrain curvature (x0.7 in concave areas; compute curvature from the heightfield on the CPU
     into a vertex attribute).
   - Break the skyline with 2-4 m fbm vertex displacement, or with an instanced scrub band along the crest (seen from
     below, so the side cards carry it).
   - Blend far terrain toward the horizon sky colour by distance: mix(col, horizonSky, 1.0 - exp(-d * 0.0015)). Or
     confirm the existing AerialPerspectiveEffect reaches it on medium.
   - Lower far-terrain patch contrast at night (drive it from a daylight uniform), so ridges stay darker than the
     horizon sky. followup2-exterior-light is moving and dimming the moon in parallel.
3. (medium) Hero lawns read as stubble on a vacant lot. The lawn fills 35-45% of every hero frame: la-rebuild-hero-golden
   y780-1328, desert-694-hero-golden y800-1328, woodland-modern-hero-golden y850-1328, desert-1118-hero-golden
   y750-915 beside the walk plus y1085 and below. It is sparse, pale yellow-green blade cards scattered evenly over a
   flat brown-olive base (frame median ~114,109,64). The blades are brighter than the ground, with no dark root and no
   density, and soil shows between them everywhere. At night the blades stay individually visible. Fix in lawn.ts:
   - Colour the ground under the lawn to match the blade root (~#4f5a2a, the turf branch of groundMaterial) so the
     gaps disappear.
   - Raise near-field density with LOD rings, e.g. 40-60k blades within 12 m of the camera, keeping the far count.
     Rebuild the rings on view change, never per frame.
   - Randomize height (0.6-1.4x) and hue per instance.
   - In the colour ramp at lawn.ts:85, mix(vec3(0.38,0.46,0.2), vec3(0.78,0.90,0.57), vH), darken the root end (~0.22)
     for base occlusion and pull the tip down.
   - Bend blade normals toward +Y (or the terrain normal) so blades take the same light as the ground.
   Lean on the Ghost of Tsushima grass talk (GDC 2021) and al-ro's MIT three.js grass. Phone low: triangles at or below
   today (use LOD rings only on medium/high, or fewer, fuller clumps on low).
P2
4. (medium) Aerial turf is uniform felt. Sunlit turf is ~(109,103,58) with a per-channel std of only ~5-6
   (la-rebuild-aerial y950-1040), with no grain, mowing pattern, edge wear or tonal change: la-rebuild y560-1050,
   woodland y620-1050, desert-694 y500-1100, desert-1118 y650-1100. Fix in the groundMaterial lawn branch:
   - 2-4 m and 0.3 m value noise (+-8%);
   - mowing stripes: 0.8 m bands along the lot axis, +-5% value, flipped by sign(dot(V, stripeDir));
   - drier, yellower turf toward the lawn edge.
   The near-black, teal shadows in the same frames belong to followup2-exterior-light (sky fill); don't duplicate it.
5. (medium) The aerial geography reads as a beach cottage on dunes. Each house sits on a low knoll a short way from a
   sand beach, with bare rolling dunes between (woodland-modern-aerial y420-560, la-rebuild y390-520, desert-694
   y390-480). The dunes are dotted with near-identical grey-green round puffballs: scrub crown cards seen from above.
   4 of the 5 aerials show no street and no neighbours. aspen-aerial shows two neighbours: one at x655-780 y445-505 and
   one at the right edge (x740-780 y380-470), set against a smooth vertical terrain cut (x700-780 y380-450). They read
   as blockout boxes: flat untextured blue-grey walls, a plain roof slab, a regular grid of identical dark-slate windows
   (~41-54,43-56,51-64), and no trim or contact shading. Cause of the windows (verified): the siteContext.ts stucco
   mixes in a window colour of (0.054,0.063,0.066) at 80% on roughness 0.94. Real Palisades homes sit on bluffs 30-60 m
   above PCH, with dense chaparral slopes and a built-up street grid. Fix:
   (a) In the coastalHeight bank, raise the cliff term (coastalSite.ts ~L68: 19 + 3.8 sin + 2.6 sin, ~19 m) to 30-45 m,
       so a sandstone face shows between lot and beach. Keep the beach 60-120 m out.
   (b) scrub.ts: 3-4 variants packed into the existing atlas (no new files), scale jitter 0.5-1.8, plants clustered
       into 3-7-plant colonies, darker olive instance colours (value ~0.35-0.55 instead of 0.61 + rnd * 0.55 at ~L92),
       and ~60% cover on the slopes.
   (c) siteContext buildNeighbours:
       - roof overhangs or parapets and a secondary garage box;
       - per-instance wall tone and texture;
       - a window mask with low roughness, mix(roughnessFactor, 0.1, window), so the panes pick up the env, plus
         per-instance window colour and brightness and a thin frame line;
       - AO darkening at the base, a faint warm per-instance emissive at night (from a daylight uniform), and aerial
         perspective;
       - <= 45-degree planted batters instead of vertical terrace cuts.
       Frame a slice of the street in each aerial; adjust the aerial views only if needed, and say so in the report.
6. (medium) Paths read as CAD polylines.
   - desert-1118-hero-golden (Front): the 3.7 m gravel arrival-drive (desertThree.ts:109) runs dead straight across the
     camera's feet. It fills y915-1085 as a uniform brown band with ruler edges and light grey curbs, and the 1.4 m walk
     meets it at a crisp T.
   - desert-694-hero-golden: the walk kinks into a sharp acute V with grey edging on both legs (x540-780 y840-935).
   - la-rebuild-aerial: the driveway slab (x340-630 y730-920) and the side walk (x545-740 y700-775) both stop
     mid-lawn, and the side walk reads as a sunken wooden trough with raised edges.
   Fix:
   - Move the desert-1118 Front camera back over the drive (e.g. z ~26, y ~2.4) or tilt it so the drive leaves the
     bottom of the frame. fitView also pulls back 'front' views on phones, so place it by the fitted pose.
   - In the path mesh builder (landscape/terrain.ts), fillet polyline joins (Chaikin, or an arc with radius >= width).
   - Drop the curb on gravel kinds in favour of a 0.3 m noisy shoulder blended into the lawn, with gravel albedo/normal
     (gravel_light, sandy_gravel) at ~0.5 m tiling.
   - Extend drives to the siteContext street and walks to a landing pad.
   - Make the la-rebuild side-walk edging sit flush.
P3
7. (medium) The ocean reads as a ripple tank. The open ocean in the aerials is a field of regular, evenly spaced, mostly
   shore-parallel bands: woodland-modern-aerial y130-420, desert-694 y140-400, desert-1118 y130-430 (aspen y150-480 and
   la-rebuild are a little more broken up). A vertical brightness profile of the woodland sea shows a clean periodic
   ripple of +-3-5 levels at one dominant wavelength. Bright crests are mostly limited to the surf zone, where the foam
   is a few thin, evenly dashed white strokes. followup-ocean-clouds changed the reflections after this build;
   swellNormals() is unchanged. Cause (verified): ocean.ts swellNormals() (~L7-30) bakes only 8 cosines into one 128 px
   tile, all within ~+-51 degrees of +z. It is sampled at p = xz * 0.0046 (~217 m repeat), and the longSwell weight
   0.112 dominates the single crossWind ripple sample (4.7x scale, weight 0.027) (~L71-76). Fix:
   - Rebuild the slope map at load from 32-48 components with Pierson-Moskowitz (or JONSWAP) amplitudes and a +-70
     degree directional spread, at 256 px. You may port the spectrum set-up from three's examples/jsm/misc/Ocean.js
     (MIT), but as a one-time CPU bake: no per-frame FFT on phones.
   - Add a third sample at an incommensurate scale and rotation (e.g. 2.37x), and raise the mid-band weight so no single
     wavelength dominates.
   - Attenuate slope with distance: slope /= 1.0 + distanceToEye * 0.004.
   - Raise the prefiltered reflectionSky blend above 0.22 (~L87), with LOD driven by slope variance and distance, while
     keeping followup-ocean-clouds' fix (no streaky cloud bands at any hour).
   - Add sparse offshore whitecaps (noise x slope threshold), and widen the swash into a 3-6 m band of irregular lace.
Lean on: the existing CC0 textures in live/public/assets/tex, three InstancedMesh and BufferGeometryUtils, and the GLSL
techniques named above. No new packages. The artifact is near its 512-file cap (~491 files in live/public): no new
files unless you delete others; pack scrub variants into the existing atlas.
Out of scope: tree crowns, moon and night light, sky fill and teal shadows, the far shadow map, bollards, glass, roofs
and sky clouds (followup2-exterior-light); interiors (followup2-interior-photo); UI (followup2-hud); tour path
generation (tour; but run the src/nav tests, since fitView feeds the tour), photo mode, editor and catalog
(editor-catalog, running). Phone low triangles and draw calls at or below today's (measure before and after;
perf-final re-profiled them).

Verify. Build, then capture before (an untouched build of main) and after into /tmp/cuby-shots/$TASK/{before,after}/
for all five homes: hero (load), golden, aerial and night on phone --q medium; hero + aerial on desktop --q high
(no --phone); hero + aerial on --q low --phone for the budget numbers. Do Aspen first: its opening frame is the key
regression. Recipe (save as /tmp/cuby-shots/$TASK/acts.py; it snaps exposure and waits for 20 accumulated frames
before each still; software GL runs at 0.1-0.5 fps, so allow ~10 min per home):
```python
# acts.py <home> <outdir> [steps]  ->  --actions JSON for tools/view.cjs (it awaits async evals)
import json, sys
H, O = sys.argv[1], sys.argv[2]
steps = (sys.argv[3] if len(sys.argv) > 3 else 'golden,aerial,night').split(',')
S = ('(async()=>{const e=engine;await new Promise(r=>requestAnimationFrame(r));e.settleExposure();'
     'for(let i=0;i<240&&e.post.accum&&e.post.accum.n<20;i++)await new Promise(r=>setTimeout(r,500));'
     'return e.post.accum?e.post.accum.n:-1})()')
V = lambda q: 'engine.nav.jumpTo(engine.spec.views.find(v=>%s)??engine.spec.views[0],{immediate:true})' % q
STEP = {'golden': ('engine.setHour(17.5); ' + V('false'), 7000), 'aerial': ('engine.setHour(17.5); ' + V('v.id==="aerial"'), 8000),
        'night': ('engine.setHour(21); ' + V('false'), 8000)}
A = [{'eval': S}, {'shot': f'{O}/{H}-hero.png'}]
for s in steps:
    js, ms = STEP[s]
    A += [{'eval': js + '; 1'}, {'wait': ms}, {'eval': S}, {'shot': f'{O}/{H}-{s}.png'}]
print(json.dumps(A))
```
```bash
cd live && npx tsc -b && npx vite build --outDir /tmp/cuby-dist/$TASK --emptyOutDir
O=/tmp/cuby-shots/$TASK/after; mkdir -p $O
for H in aspen woodland-modern la-rebuild desert-694 desert-1118; do
  xvfb-run -a -s "-screen 0 1600x1000x24" node ../tools/view.cjs --dist /tmp/cuby-dist/$TASK --home $H --view hero \
    --phone --q medium --settle 8000 --fps 300 --json $O/$H.json --actions "$(python3 /tmp/cuby-shots/$TASK/acts.py $H $O)"
done
```
Re-sample the regions quoted above (python3 + PIL) and report before/after:
- aspen: hero house width, and foreground texture energy in y800-1300 (mean |gradient|);
- the aspen ridge: luminance vs the sky above it, day and night;
- lawn: blade/base contrast and gaps in the heroes;
- aerial turf: std in the la-rebuild aerial;
- ocean: the dominant period in a vertical profile of the woodland sea.
Look at every image yourself. Run gemini-qa on the heroes ("does the foreground and the hillside read as a real photo of
a Pacific Palisades lot? what looks CG?") and on the aerials ("does this look like a real drone photo of a Palisades
bluff-top home above the Pacific?"), and fix what it rightly flags. Run npx vitest run src/landscape src/nav
src/builder; regenerate only the landscape goldens you intend to change and list them.
