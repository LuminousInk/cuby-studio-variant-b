TASK=followup2-exterior-light. Read tools/agents/COMMON.md first and follow it.
Goal: exterior light that reads like a real architectural photograph at every hour. By day, tree crowns are darker
masses against the sky with a lit rim, shadowed ground keeps its colour and texture, every tree is grounded by a shadow,
and glazing mirrors the sky and planting. At night, a faint raking moon, dark falloff on the walls, ridges as
silhouettes, warm spill from the lit openings and a pool of light under every bollard. From inside, the view through
the glass is crisp. This is the second QA round. Round 1 (followup-exterior-light, merged) fixed the self-lit night
foliage and added the moon, the window probe and the night env dim; several of those now overshoot. Fix causes, not
symptoms. Work in priority order (P1, P2, P3); if time runs out, list precisely what is left in the report.

Evidence: second-pass visual-QA captures /tmp/cuby-shots/qa2/<home>-{hero,hero-golden,aerial,interior,night}.png
(hero = the opening view right after load at the home's default hour; hero-golden = 17.5 h from spec.views[0]; aerial =
the 'aerial' view at 17.5 h; interior = the first walk view at 12:00; night = 21:00 from spec.views[0]; desert-694 and
desert-1118 have no 'hero' id, so their views[0] is 'front'). iPhone-13 frame 780x1328 px (390x664 CSS px), ?q=medium,
shot after 16-20 accumulated frames; coordinates below are in those pixels; desert-694 = model/homes/desertOne.ts,
desert-1118 = desertThree.ts. First-pass captures for comparison are in /tmp/cuby-shots/qa/. The build was main 8c5f8ac
(15:24 UTC, after perf-final), BEFORE kitchens-baths, clouds-marine, load-time and followup-ocean-clouds merged (the last
three touched Engine.ts, sky.ts, weather.ts, post.ts, ocean.ts and materials.ts). Re-capture on your own build first
(recipe at the end) and drop anything that no longer reproduces. Where two reviewers reported the same defect it is
merged into one finding. Causes marked "verified" were checked in code on current main; line numbers are approximate.

Parallel work: followup2-site-ground owns the terrain/ground/lawn/scrub/ocean/neighbour shaders (groundMaterial.ts,
coastalSite.ts, scrub.ts, lawn.ts, terrain.ts, siteContext.ts, ocean.ts). followup2-interior-photo owns the walk-mode
grade, AA/FXAA, the interior probes (probes.ts) and floorBounce. Keep your post.ts edits to the night branch of setLight
and the exterior AO distance fade. If you need a hook in groundMaterial.ts, keep it to a few lines (a uniform).

P1
1. (high) Pale, frosted tree crowns by day. In la-rebuild-hero-golden.png the left eucalyptus (x60-275 y410-600) has a
   median leaf colour of about (121,131,126), nearly the sky right behind it (~108,122,132), so the crown dissolves. The
   upper crown of the right foreground tree (x670-780 y285-450) is cream or pale grey-green (~128-160,130-157,115-133,
   against lit stucco ~180,160,141); only y450-520 is a normal green (~71,78,61). Also: the desert-694-hero-golden left
   olive (x0-250 y255-700, ~119,118,99, highlights to ~162,148,131), the pale ghost eucalyptus behind the
   woodland-modern-hero-golden roof ridge (x450-670 y355-500) and the desert-1118-hero-golden left tree (x0-170 y330-700,
   ~117,119,114). The leaf p25-p75 spread is only ~20 levels, so there is no dark interior or self-shadowing. The darker
   desert-694 right tree (~85,90,48) shows what is missing. Causes (verified): the leaf atlases are bright (eucalyptus mean
   sRGB 103,136,117; olive 126,141,113). specimenTrees.ts styleLeaves() multiplies by a vertex light of
   0.71+0.25h+0.22*rand, up to 1.18 at the crown top. A 0.24 back-face transmission term adds to that. On top comes a
   white emissive: specimenTrees.ts:219 (0xffffff, 0.07, emissiveMap = crown.map) and coastal.ts:352-354 (0.065).
   Engine.updateFoliageLight() scales these by daylight, so they glow at full strength by day. Fix: set the base emissive
   to 0 in both files. Replace it in onBeforeCompile with a view- and sun-dependent translucency term, fed from applyHour
   and zero after sunset:
   totalEmissiveRadiance += sunColor * diffuseColor.rgb * 0.35 * pow(saturate(dot(-viewDir, sunDirView)), 6.0).
   Clamp the vertex light to 1.0 or below (e.g. 0.62 + 0.3h). Bake per-vertex crown occlusion in styleLeaves():
   ao = mix(0.35, 1.0, smoothstep(0.2, 1.0, length(p - crownCentre) / crownRadius)), multiplied into the vertex colour.
   Regrade the atlases (or scale foliage.color) to leaf albedo ~0.08-0.15 linear (mean sRGB ~70-90), keeping the silvery
   olive/eucalyptus hue. Assert crown.map.colorSpace === SRGBColorSpace. Check that aerial perspective is not lifting
   near-field foliage (compare with the aerial-perspective effect off). Don't bring back the round-1 night glow. Targets:
   every crown darker than the sky behind it and well below lit stucco, leaf p25-p75 spread >= ~40 levels.
2. (high) Night exteriors are lit like day-for-night (an over-correction since pass 1). la-rebuild-night stucco median
   (72,80,89) (x300 y600 = 69,77,86; x520 y700 = 70,78,86), against (36,43,50) in /tmp/cuby-shots/qa/la-rebuild-night.png.
   It is flat: p10-p90 is only 70-74, with no gradient or eave shadow. desert-694-night stone at x300 y560 is (67-69,68-71,
   75-78), against (26,30,37) in pass 1. desert-1118-night stone is ~(49-62,50-64,57-70). Lawns are saturated green
   (~21-25,38-39,12-15) edge to edge in every home with no falloff (pass 1 ~9,17,10), under a sky of ~(7-11,20-25,35-42),
   so walls are ~4x brighter than the sky. aspen-night: the backdrop ridge (x0-780 y420-640, mean 29,39,37, patches up to
   51,64,64) is a mottled teal camo about 2x the luminance of the sky above it (11,25,42) instead of a silhouette.
   woodland-modern-night: the 4 m slider is bright inside (~142,125,112), but the strip in front of it (x170-325
   y760-790) stays ~32, so no light spills out. (The leaf shadows on LA's right stucco x580-720 y560-700 fit a moon key;
   they are not a bug.) Causes (verified): Engine.buildLightPool (~L966-971) sets moonDirection to towardHero rotated by
   only 0.60/-0.88 rad, with y 0.54. That puts the moon on the camera side, so it front-lights every hero facade.
   applyHour (~L907-909) sets sun.intensity 0.30 and colour #b8cbec at the night exposure of 3.15 (sky.ts lookFor).
   scene.environmentIntensity = 2.1 * lerp(0.15, 1, daylight) still leaves ~0.32 at night, plus nightFill 0.10.
   Fix:
   a) Put the moon 100-140 degrees in azimuth from towardHero and ~35 degrees up, for a raking or rim light. Intensity
      ~0.08-0.12, colour ~#8fa6d6. (@takram/three-atmosphere exports getMoonDirectionECEF if you prefer a real moon
      azimuth, but the art direction, raking and never frontal, wins.)
   b) Lower the env floor to ~0.05-0.08 of day and re-tune nightFill.
   c) Add a scotopic desaturation after tone mapping at night only (post.ts setLight, elevation < -6), so lamps and lit
      windows stay warm:
      lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(c, lum * vec3(0.78, 0.88, 1.0), (1.0 - daylight) * 0.6 * (1.0 - smoothstep(0.05, 0.4, lum))).
   d) Window spill. A single windowSpill SpotLight already exists (Engine.ts ~L1020-1027): it sits on the widest opening
      facing the hero, has a 4.6 m range and angle 0.55, and runs at 11*level. Find out why the woodland strip stays
      ~32 (wrong opening, aim, range or exposure). Then give each large lit opening (sliders and window walls of about
      2 m or more) one unshadowed warm SpotLight (or a RectAreaLight), aimed out and down ~45 degrees, with angle ~1.0,
      penumbra 1 and distance ~5 m, inside the fixed light pool so shader variants stay stable. Count per tier: e.g. low
      1, medium 2, high 4.
   e) Ridges. After a)-c), re-measure the aspen ridge. If it is still brighter than the horizon sky, coordinate with
      followup2-site-ground, which is replacing the far-terrain palette; add at most a uniform hook in groundMaterial.ts.
   Targets at 21:00 (exposure 3.15): white stucco ~35-45/255 with a visible lit/shade gradient; dark siding ~8-15 with
   its boards still readable (the round-1 floor); lawn < 15 and desaturated outside the path-light pools; ridges darker
   than the horizon sky; warm light on the deck and planting in front of every large lit opening.
3. (high) Shadowed ground goes near-black and turns green or teal in the aerials. In desert-1118-aerial.png the house
   shadow (x0-200 y470-620) ranges from (15,30,20) to (33,48,57) against sunlit lawn of (106-114,102-107,54-58), so it
   reads as a lagoon. la-rebuild-aerial at x100 y700 is (14,28,17) against (103,96,51), and its house and palm shadows
   (x0-330 y560-780) are crushed to ~(14,29,17). woodland-modern-aerial at x60 y700 is (17,29,18) against (112,104,57).
   desert-694-aerial at x700 y1000 is (24,36,19) against (107,101,54). aspen-aerial x600-700 y560-615 is flat dark teal
   (~30,38-44,43-52) with hard edges. Shadow/sunlit in linear light is ~8-10%, and only ~3% in red, which explains the hue
   shift. This is unchanged since pass 1 (qa/la-rebuild-aerial x100 y700 = 13,27,17). A golden-hour sky lights grass in
   shadow to ~25-35% of sunlit at about the same hue. Cause: sun.intensity follows the peak of sunIrradiance, while
   environmentIntensity is fixed at 2.1 at full daylight. Fix: drive the exterior sky fill from the atmosphere's sky
   irradiance (@takram/three-atmosphere's SkyLightProbe is installed and vanilla), or add an exterior HemisphereLight
   with the atmosphere sky colour above and the terrain albedo below, sized so shadow/sunlit on the terrain lands at
   ~0.25-0.35 linear. Dump the compiled coastalGround program and confirm it gets USE_ENVMAP and env diffuse. If it
   does not, add the smallest hook in groundMaterial.ts. Check whether exterior N8AO (post.ts ~L248: aoRadius 1.1,
   distanceFalloff 0.9) darkens sun shadows further at aerial distance, and fade AO out beyond ~40 m. Soften far shadow
   edges (PCF radius scaled with distance) if they are still hard.
P2
4. (medium) Glass, both sides. You own the thin-window shader (materials.ts ~L575-600) and windowEnvironment.ts.
   a) From outside by day, glazing is a matte grey veil over a dim interior. la-rebuild-hero-golden right window
      (x590-725 y630-705) has a median of (82,78,75) and p10-p90 luminance 68-103, beside stucco at ~(179,159,140). The
      LA window bank (x235-390 y635-710) and the desert-694 windows (x280-460 y615-700) look the same: they show only the
      interior, with no reflection of sky, trees or lawn. The woodland slider (x170-325 y615-750) shows only a faint
      grey-blue in its upper panes (~71,72,80). Fix:
      - Check that WindowEnvironment captures after the garden upgrade and the specimen trees have loaded (load-time
        changed the load order), from in front of the main facade, with box bounds that include the nearby trees.
      - Raise the daylight multiplier (windowEnvironment.ts:110, lerp(0.36, 1.42, daylight)) to ~2.0 at daylight 1.
      - Glass: roughness ~0.02, metalness 0, ior 1.52, specularIntensity 1.
      - Scale the transmitted interior radiance by (1 - fresnel) so reflections dominate off-axis.
   b) From inside at noon, the view through the glass is veiled and carries a ghost reflection of the yard. In
      la-rebuild-interior.png the window (x620-780 y440-700) averages (194,193,179), at saturation 0.10, and shows
      horizontal pastel pink and green wavy bands with no readable horizon (pass 1 showed a crisp ocean). The woodland
      slider (x20-330 y470-840) is readable but washed (~182,179,169, saturation 0.10), with tan and grey wavy streaks
      across the tree and sky (x20-305 y485-665). desert-1118 (x185-365 y385-670) is milky, at saturation 0.13. Causes
      (verified):
      - The glass is DoubleSide, and windowEnvironment.ts applies the box-projected site probe to both sides with no
        camera-side test. The probe is captured outside with walls, roofs, ceilings and furniture hidden, at
        envMapIntensity ~3 at noon, so a reflection vector that points into the room is projected through the hidden
        house to the yard.
      - The indoor branch of the thin-window shader sets outgoingLight = reflectedLight.indirectSpecular * 1.92 with a
        minimum alpha of 0.13 (diffuseColor.a = 0.13 + 0.83 * grazing). That lays the bright reflection over the
        backdrop at every angle.
      - The 4-tap backdrop blur (d = 1.3 texels) softens the view further, but only slightly.
      Fix:
      - Gate the site probe by the camera's side: pass each pane's outward normal, and enable uWindowProbe only when
        dot(cameraPosition - vPanePosition, outward) > 0.
      - On the room side, use the RoomProbes cube (or none) at envMapIntensity ~0.15-0.3, with a Fresnel-only alpha of
        ~0.04 + 0.9 * grazing, no 1.92 gain, scaled by the interior/exterior luminance ratio. Minimal version: when
        engine.indoors && nav.mode === 'walk', disable uWindowProbe and set glass.envMapIntensity ~0.2.
      - Indoors, cut the backdrop blur offset to 0.5 texel or less (a single tap is fine).
      Window metering (glass ~1.5 stops above the walls) belongs to followup2-interior-photo. The pastel banding on the
      distant hillside is terrain texture (followup2-site-ground).
5. (medium) Trees away from the house cast no shadow. aspen-hero-golden's foreground crowns (x0-120 y845-895 and
   x485-655 y915-1035) float with no shadow at 17:30 (followup2-site-ground replaces those near-camera scrub cards, but
   the trees beyond them need shadows too). In the woodland-modern-aerial the dune trees (centre x280-500 y380-530, palms
   x140-230 y300-460) cast no shadow on the sand. In the desert-694-aerial the eucalyptus trunk leaves a thin shadow line
   on the lawn (x375-650 y495-507), but its crown shadow, which would land further out, is missing: a clipped receiver
   box. Trees near the house do cast long hard shadows (desert-1118-aerial x560-780 y800-990). Cause (verified):
   Engine.fitShadow (~L796) fits the single orthographic sun shadow camera to home.bounds.expandByScalar(9). Fix: add a
   second, static far shadow map for vegetation and terrain: three's addons/csm/CSM.js (MIT) with 2 cascades, or a
   separate 1024-2048 map covering ~160 m. Re-render it only when the hour changes (shadowsDirty), and sample it where a
   fragment falls outside the near map. Cheaper option for low/medium: instanced elliptical blob-shadow decals under
   specimen trees and scrub, stretched along -sunDirection by height / tan(elevation) and faded with daylight.
6. (medium) Bollards glow but light nothing. In desert-1118-night the bollards at ~x440 y770 and x447 y800 light nothing.
   Only the one at x460 y845 lights the walk, as a horizontal comet streak (x300-450 y850-880). In desert-694-night the
   bollards at ~x300 y772 and x767 y731 have lit lenses over unlit paving. The one at x476 y792 throws a short streak to
   its right (x485-560 y812-830, up to 171,138,104). The la-rebuild path behaves the same way. Cause (verified,
   landscapeLights.ts): every fixture from keep(paths, 8) (~L111) gets an emissive lens, but only keep(pathFixtures,
   pathLimit) (~L105-128; 1 on low, 2 on medium, 4 on high) gets a SpotLight. That light sits 0.33 m up, about width/2
   + 0.25 m from the path centre, aimed at the centreline, so it hits the paving at a grazing ~15-20 degrees. Fix: add an
   instanced additive ground decal under every fixture: radial falloff, radius ~1.2-1.6 m, #ffd2a5, draped on the
   ground, polygonOffset, depthWrite false, intensity driven by LandscapeLights.setLevel. Keep real SpotLights only for
   the nearest N, to shade nearby plants. Aim them almost straight down (target = position + (0,-1,0) plus a small
   offset toward the path), angle ~1.0-1.1, penumbra 1, distance ~2.5 m.
P3
7. (low) Flat cloudless sky in the opening views. In woodland-modern/la-rebuild/desert-1118-hero-golden the sky runs
   from a zenith of ~(51-56,72-76,102-106) to a horizon of ~(81-90,101-109,122-132), nearly the same in every home. It
   has no clouds and no warm glow toward the sun, while the facades are lit warm (la-rebuild stucco ~179,159,140). The
   upper ~35% of every portrait frame (y100-500) is empty. clouds-marine and followup-ocean-clouds merged after this
   build and changed weather.ts, sky.ts and post.ts, so re-capture first. If the sky is still empty: DEFAULT_SKY is
   'Fair' and weatherFair = daylight, and medium has no volumetric clouds, so weatherSheet stays 1 (post.ts ~L409-412).
   Yet fairClouds() (weather.ts ~L114-121) contributes nothing. Likely causes: smoothstep(0.55, 0.68, field) leaves this
   part of the sky empty, or the view or harness sets weatherVisible to 0. Lower the threshold or raise coverage near the
   sun azimuth, add forward-scatter brightening toward the sun, and add a subtle warm horizon haze band on the sun side.
   Do not bring back the streaky cloud reflections on the ocean that followup-ocean-clouds fixed (check the aerials).
8. (low) Roofs read as cardboard from above. aspen-aerial roofs (x220-730 y600-830) are uniform matte taupe planes with
   one small vent. The garage roofs authored as flatSurface: 'gravel' (aspen.ts ~L416-418) look the same as the
   membrane roofs (garage ~123,104,87 vs main ~136,120,109). The la-rebuild-aerial main flat roof (x300-650 y500-620)
   is a blank plane with a couple of tiny boxes. A roofGravel material exists (materials.ts:546: gravel_light, tile
   0.75, #d6d0c4 lerped 0.22 toward the roof colour at ~L734) and roofs.ts:175 selects it. Find out why it does not read
   at aerial distance; it is probably mipped to a flat colour with too little albedo contrast. Fix:
   - a lighter, higher-contrast ballast tone with a coarser macro-variation layer;
   - a membrane roll-seam normal (~1 m, generated at runtime);
   - a world-space grime/roughness mask with darker streaks toward the drains;
   - 50 mm metal coping on parapet edges;
   - instanced condensers (reuse the aircon model), vent stacks and skylight curbs, one InstancedMesh per type.
   Round 1 listed the same item as P3: check what landed first.
Lean on: three addons (CSM.js, RectAreaLightUniformsLib, the box-projected env GLSL already in windowEnvironment.ts),
@takram/three-atmosphere (SkyLightProbe, getMoonDirectionECEF), postprocessing Effects. No new packages. The artifact is
near its 512-file cap (~491 files in live/public): generate textures at runtime or reuse existing ones; add no files
unless you delete others.
Out of scope: terrain/ground/lawn/scrub/paths/ocean/neighbours (followup2-site-ground); walk-mode grade, AA/softness,
interior probes, furniture and spawns (followup2-interior-photo); UI (followup2-hud); lightmap bake (lightmaps), the
photo-mode path tracer, tour paths, the editor and catalog (editor-catalog, running). Keep phone low within ~10% of
today's fps and draw calls (measure before and after with --q low --phone).

Verify. Build, then capture before (an untouched build of main) and after into /tmp/cuby-shots/$TASK/{before,after}/
for all five homes: golden, aerial, dusk, night and interior, on phone --q medium, plus hero + night on desktop --q high
and hero on --q low --phone for budget numbers. Recipe (save as /tmp/cuby-shots/$TASK/acts.py; it snaps exposure to
its target and waits for 20 accumulated frames before each still; software GL runs at 0.1-0.5 fps, so allow ~10 min
per home):
```python
# acts.py <home> <outdir> [steps]  ->  --actions JSON for tools/view.cjs (it awaits async evals)
import json, sys
H, O = sys.argv[1], sys.argv[2]
steps = (sys.argv[3] if len(sys.argv) > 3 else 'golden,aerial,dusk,night,interior').split(',')
S = ('(async()=>{const e=engine;await new Promise(r=>requestAnimationFrame(r));e.settleExposure();'
     'for(let i=0;i<240&&e.post.accum&&e.post.accum.n<20;i++)await new Promise(r=>setTimeout(r,500));'
     'return e.post.accum?e.post.accum.n:-1})()')
W = 'engine.spec.views.find(v=>v.mode==="walk")'
V = lambda q, f='engine.spec.views[0]': 'engine.nav.jumpTo(engine.spec.views.find(v=>%s)??%s,{immediate:true})' % (q, f)
STEP = {'golden': ('engine.setHour(17.5); ' + V('false'), 7000), 'aerial': ('engine.setHour(17.5); ' + V('v.id==="aerial"'), 8000),
        'dusk': ('engine.setHour(19.5); ' + V('false'), 7000), 'night': ('engine.setHour(21); ' + V('false'), 8000),
        'interior': ('engine.setHour(12); ' + V('v.mode==="walk"', W), 9000)}
A = [{'eval': S}, {'shot': f'{O}/{H}-hero.png'}]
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
Re-sample every pixel value quoted above (python3 + PIL, 5x5 means or region medians and percentiles) and report
before/after in a table:
- day: crowns darker than the sky behind them, leaf p25-p75 spread >= ~40;
- night: stucco 35-45, lawn < 15 outside pools, ridges darker than the horizon sky, spill in front of lit openings;
- aerial: shadowed lawn / sunlit lawn >= ~0.25 linear at about the same hue;
- glass: exterior panes show sky and tree reflections; from inside, view saturation >= ~0.2 with no streaks;
- shadows: dune trees and far crowns shadowed;
- bollards: a pool under every lens.
Look at every image yourself. Run gemini-qa on the golden and night heroes and on an aerial ("does this read as a real
golden-hour / twilight architectural photograph? what looks CG?") and fix what it rightly flags. Run
npx vitest run src/engine src/landscape src/builder; regenerate only the goldens you intend to change (materials,
landscape) and list them.
