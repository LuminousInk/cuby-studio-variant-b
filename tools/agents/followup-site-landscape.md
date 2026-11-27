TASK=followup-site-landscape. Read tools/agents/COMMON.md first and follow it.
Goal: the land around every home must read as a real Pacific Palisades hillside lot in the aerial and hero views:
a bluff dropping to a beach and surf line, chaparral and coastal sage on the slopes, neighbouring roofs and the Santa
Monica Mountains around it, rocks that belong to the slope, and turf or planting all the way to the lens. Today the
aerials read as a cabin on a sand dune beside a grey lake, and the hero foregrounds end in a ruler-straight grass line.

Evidence: visual-QA captures /tmp/cuby-shots/qa/<home>-{hero-initial,hero-golden,aerial,night}.png (iPhone-13 frame,
780x1328 px, ?q=medium; coordinates below are in those pixels; homes woodland-modern, aspen, la-rebuild, desert-694 =
model/homes/desertOne.ts, desert-1118 = desertThree.ts). They were built from main e93a557 (10:17 UTC), before the
lightmaps, tour and ux-motion merges: re-capture on your own build first (recipe at the end) and drop anything that no
longer reproduces. The still-running qa-sweep drafted tools/agents/followup-site-context.md on the same problem
(woodland-modern evidence in /tmp/cuby-shots/qa-sweep/before/phone-low/woodland-modern/): if it is in your tree, read it
too; this task covers it.

Findings (causes verified in code):
1. (high) Ocean and shoreline. In every aerial (clearest desert-694, la-rebuild, woodland-modern, desert-1118, aspen) the
   top third is a flat slate-grey ocean slab with faint horizontal streaks and no visible swell, directly behind a
   featureless tan plane running from the lot to the water. Where the terrain meets the water there is a hard stepped
   notch / vertical cut (desert-694-aerial x0-80 y410-440; la-rebuild-aerial x0-50 y420-445; woodland-modern-aerial
   x680-780 y425-450): the edge of the terrain grid is inside the aerial frustum. No bluff face, beach or surf line, no
   neighbouring houses or street, no ridge backdrop. la-rebuild-hero-initial.png / -hero-golden.png show an empty
   plain to the horizon at left (x0-90 y680-720). (The plain <home>-hero.png files are a repeat of the night state.) NOT bugs, leave them: oceanLevel() = -(slope.drop ?? 40) + 1.5 puts the water ~38 m down (the drop
   is just hidden behind the brow of a smooth, empty descent), and the sun-glitter smoothstep is correct (at 17.5 h the
   sun is 12-17 deg up and off to the side of these views).
2. (high) Bare tan hillside. aspen-aerial.png y350-640 is a near-uniform beige/khaki plane with only low-frequency
   mottling; in aspen-hero-golden.png (and -initial) the hill behind the house (y470-570) is a smooth tan dome that reads
   as a sand dune; the same bare ground surrounds the lot in every aerial. groundMaterial.ts scrub mask
   (smoothstep(0.39, 0.70, patches), ~L138-145) covers too little and is too light. Real Palisades slopes are dense
   chaparral/coastal sage scrub (dark olive and grey-green masses: laurel sumac, toyon, oak) with scattered bare soil.
3. (high) Hero foreground bare, blurry, ruler-edged. desert-1118-hero-golden.png: grass clumps stop along a straight line
   at y~865; below (y870-1060) a smeared, magnified brown ground texture with no blades (median ~(125,110,80) vs lawn
   ~(113,105,67)). la-rebuild-hero-golden.png: the same line at y~895-920. Cause: these hero cameras stand off the lawn
   mask on bare hillside; turf shading and clumps both end on lawnAt()'s hard binary boundary (terrain.ts:195), so
   seeding clumps around the camera in lawn.ts would not help (lawnAt rejects them). aspen-hero-golden.png is green but
   has no clumps from y~790 down: its camera (-15.9, 2.8, 46.6) is ~47 m from the house centre, outside the fixed
   30 m clump disc (Engine.ts ~L369 buildLawn radius: 30), and a hillsideRocks() outcrop sits in that foreground, so the
   green shading and lawnAt() disagree there.
4. (medium) Copy-paste rock rows. Far outcrops are copies of the same 'coastal_outcrop' scan in one row at one distance,
   same orientation and similar size, with no shadow or contact darkening under a 16 deg sun: woodland-modern-aerial 4
   copies y465-510 (x~120-170, 260-320, 425-480, 650-700); desert-694-aerial 4-5 at y430-470 (x~100-160, 270-330,
   450-510, 665-730); desert-1118-aerial ~5 at y440-470. vegetation.ts hillsideRocks() (L353): golden-angle ring
   r 24-65 m, rot = atan2(-dx,-dz) +- 0.22 rad (nearly identical on a uniform slope); L300-301 queue
   coastal_outcrop/coastal_boulder with { castShadow: false }.
5. (medium) Stray boulder in the aspen hero: aspen-hero-golden.png x370-465 y955-1045, a lone ungrounded scan ~10 m in
   front of the camera (z~35-37) on what reads as lawn; the strongest focal point in the foreground, a dark blob at
   night (aspen-night.png). It is not a site.rocks entry (those are at (-21,13.5) and (18.5,14.5)); it is a
   hillsideRocks() outcrop.
6. (medium) Front walks are rigid slabs that end in turf. desert-1118-hero-golden.png entry walk x325-445 y745-795 reads
   as a tilted wedge with a thick side lip, like a ramp, and dead-ends mid-lawn (desertThree.ts entry-path pts
   [[1.5,14],[1.5,10.5],[1.5,7.6]]). desert-694-hero-golden.png walk x200-390 y785-845 stops mid-lawn with a square
   raised end (desertOne.ts front-path ends at [2.2,13.2]) and its bollard stands on the walk surface (x~250); in
   desert-1118 the bollard is at the walk's right edge. Both are kind 'gravel' but render as smooth light concrete.

Do:
1. terrain.ts: shape the off-lot descent into a visible bluff band steep enough for groundMaterial's 'rock' term to take
   over, then a beach and a surf/foam strip where it meets the water (foam in ocean.ts by distance to shore); optionally
   deepen site.slope.drop per home. Extend the terrain grid / far ring past the farthest authored camera radius, or add
   a skirt ring whose outer vertices drop below sea level, and fade terrain into the haze by distance, so no aerial shows
   a notch or tile edge. Keep the coastal sightline and distinct terrain per home.
2. Far context: a low-poly Santa Monica Mountains silhouette (procedural fbm ridge ring or backplate mesh, hazed by the
   existing aerial perspective) behind and beside the lot, plus 10-30 instanced neighbour-house masses (stucco wall and
   dark/flat roof boxes, 2-3 InstancedMesh draws total) on graded terraces below and beside the lot, with a street hint;
   keep them out of every authored camera's near field and out of the ocean view axis.
3. groundMaterial.ts: widen the wild-hillside scrub mask to ~60-70% coverage, tint toward dark olive (~#4a5236) and
   grey-green (~#6d7462) with scattered bare soil, add a 2-4 m noise octave and a tiling detail normal so it reads at
   aerial distance. vegetation.ts scrubPatches()/coastal batches: several times today's shrub-clump density across the
   hillside, with cheap impostor cards (crossed quads or camera-facing cards baked from the clump) beyond ~60 m.
4. Lawn edge and foreground: turn lawnAt() into a soft value / signed distance perturbed by ~1 m of noise and feather
   1.5-3 m in BOTH the ground-shader lawn->soil blend and clump density/height/colour. Extend the lawn mask (or a
   groundcover / decomposed-granite / planting bed) under each authored exterior view's foreground; if a camera clearly
   stands in the wrong place, move it onto the lawn in the spec instead. Make the clump radius follow the lawn extent
   instead of a fixed 30 m, or add a near-field clump set around authored exterior cameras where lawn is true. Add a
   high-frequency soil/turf detail albedo+normal (0.4-0.6 m tiling) blended in by camera distance.
5. hillsideRocks(): full random yaw, per-axis scale jitter 0.7-1.4 and a wider scale range, bury 1.1-1.4 x scale,
   2-3 clusters with satellite boulders instead of a ring, mirrored instances (negative X scale) for variety (or one
   more Poly Haven CC0 rock scan, <= 600 KB, via assets-pipeline), castShadow: true (the shadow map is static) or a soft
   AO blob decal under each, scrub around them. Reject positions within ~25 m of any authored exterior camera or inside
   its lower frustum, and anywhere the ground shades as turf (fix the aspen turf-shading vs lawnAt() mismatch).
6. Paths: build path meshes as subdivided strips (one segment per ~0.5 m) draped to ground(x,z)+0.02 with a small bevel
   instead of a tall lip; render kind 'gravel' with the existing gravel_light / sandy_gravel textures (or another
   ambientCG/Poly Haven CC0 gravel, <= 1024 px webp) and a soft shoulder blended into the ground; extend the authored
   pts to the driveway or lot edge (or end on a landing pad); offset bollards (src/engine/landscapeLights.ts) to the
   path edge (width/2 + 0.25 m).
7. ocean.ts: raise the long-swell slope amplitude (0.056 at ~L65) to ~0.10-0.12 so swell is visible from the aerials;
   leave the glitter smoothstep alone.
Lean on: Poly Haven / ambientCG CC0 textures and rock scans via assets-pipeline/fetch.mjs (credit in CREDITS.md),
@dgreenheck/ez-tree bush presets if they make better shrub-clump variants than today's scrub, three InstancedMesh and
BufferGeometryUtils. Phone low tier triangles/draw calls must stay at or below today's (measure before/after;
perf-final re-profiles later).
Out of scope: tree species and night foliage glow (followup-exterior-light), house materials/roofs, interiors, UI, the
tour path (tour) and photo mode (photo-mode).

Verify. Build, then capture before (an untouched build of main) and after for all five homes into
/tmp/cuby-shots/$TASK/{before,after}/ with the QA recipe below (it snaps exposure to its target and waits for 20
accumulated frames before each shot; software GL runs at 0.1-0.4 fps, so allow ~10 min per home):
```python
# acts.py <home> <outdir> [steps]  ->  --actions JSON for tools/view.cjs (it awaits async evals)
import json, sys
H, O = sys.argv[1], sys.argv[2]
steps = (sys.argv[3] if len(sys.argv) > 3 else 'golden,aerial,night').split(',')
S = ('(async()=>{const e=engine;await new Promise(r=>requestAnimationFrame(r));'
     'const iw=e.indoors&&e.nav.mode==="walk",a=e.probes&&e.probes.active?1.23:1.39;'
     'e.exposureNow=e.baseExposure*(iw?a+(0.88-a)*e.practicals:1);'
     'for(let i=0;i<240&&e.post.accum&&e.post.accum.n<20;i++)await new Promise(r=>setTimeout(r,500));'
     'return e.post.accum?e.post.accum.n:-1})()')
V = lambda q: 'engine.nav.jumpTo(engine.spec.views.find(v=>%s)??engine.spec.views[0],{immediate:true})' % q
STEP = {'golden': ('engine.setHour(17.5)', 6000), 'aerial': (V('v.id==="aerial"'), 8000),
        'night': ('engine.setHour(21); ' + V('true'), 8000),
        'interior': ('engine.setHour(12); ' + V('v.mode==="walk"'), 9000)}
A = [{'shot': f'{O}/{H}-hero-initial.png'}]
for s in steps:
    js, ms = STEP[s]
    A += [{'eval': js + '; 1'}, {'wait': ms}, {'eval': S}, {'shot': f'{O}/{H}-{s}.png'}]
print(json.dumps(A))
```
```bash
cd live && npx tsc -b && npx vite build --outDir /tmp/cuby-dist/$TASK --emptyOutDir
xvfb-run -a -s "-screen 0 1600x1000x24" node ../tools/view.cjs --dist /tmp/cuby-dist/$TASK --home $H --view hero \
  --phone --q medium --settle 8000 --fps 300 --json $O/$H.json --actions "$(python3 acts.py $H $O)"
```
Also shoot hero + aerial with --q high (desktop, no --phone) and with --q low --phone for the budget numbers
(frame calls/triangles before vs after). Look at every image yourself; gemini-qa the aerials ("does this look like a
real drone photo of a Pacific Palisades hillside home? what looks CG?") and the hero foregrounds, and fix what it
rightly flags. Run npx vitest run src/landscape src/builder; regenerate only the landscape goldens you intend to
change and list them in the report.
