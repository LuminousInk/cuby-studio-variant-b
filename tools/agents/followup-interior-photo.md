TASK=followup-interior-photo. Read tools/agents/COMMON.md first and follow it.
Goal: every walk-mode spawn view should look like a listing photographer's daylight interior shot: bright, correctly
exposed rooms with a ceiling lit by bounce, smooth sun patches, no light leaking at joints, and a composed view of a
well-staged room (no lens-hugging sofa backs, no blocked or flat-black fireplace, no block-out kitchen parts, no
black-hole sofas, no rust-orange floor). The causes below were verified in code by the visual QA; fix causes, not
symptoms. Work in priority order (P1, then P2, then P3); if time runs out, list what is left precisely in the report.

Evidence: visual-QA captures /tmp/cuby-shots/qa/<home>-interior.png (walk mode, 12:00, the first walk view: 'great' in
woodland-modern, aspen, la-rebuild and desert-1118 = desertThree.ts, 'living' in desert-694 = desertOne.ts; iPhone-13
frame 780x1328 px, ?q=medium, exposure 1.538; coordinates below are in those pixels). They were built from main e93a557
(10:17 UTC) BEFORE the lightmaps merge, and shot only 2-3 frames after each jump at 0.2-0.3 fps (unconverged
accumulation, i.e. the look while moving). Re-capture on your own build first (recipe at the end), both right after the
jump and after >= 20 accumulated frames, and drop anything that no longer reproduces. The still-running qa-sweep drafted
tools/agents/followup-light-seams.md on finding 5 (evidence in /tmp/cuby-shots/qa-sweep/before/phone-low/
woodland-modern/{great,kitchen,dining,bedroom}-12.png): if it is in your tree, read it too; this task covers it.

P1
1. (medium, high leverage) The shadow-kernel patch never runs. Engine.ts:28-39 replaces three's per-pixel IGN-rotated
   PCF with a fixed tent kernel, but the regex is anchored on the GLSL comment '// Use IGN to rotate sampling pattern
   per pixel', which three's built ShaderChunk has stripped (checked with node: regex.test(chunk) is false; the chunk
   still contains interleavedGradientNoise(gl_FragCoord.xy)). So every shadow edge carries per-pixel noise that only
   AccumulatePass averages out (after 3 still frames, never while moving). Evidence: aspen-interior.png sun patch on
   rug/floor x580-780 y820-1000 is halftone-dithered (grain continues below the chip row); woodland-modern-interior.png
   floor wedge x350-475 y800-835 and the grainy smear at the foot of the marble surround x440-470 y750-810. Fix: anchor
   the replace on code (e.g. /float phi = interleavedGradientNoise\( gl_FragCoord\.xy \) \* PI2;[\s\S]*?\) \* 0\.2;/,
   first = 2D-PCF occurrence only), throw/log in dev when the chunk is unchanged after the replace, and add a vitest
   that asserts the patch applied. If walk-mode edges are still coarse, use a per-frame-smooth filter for walk mode
   (VSMShadowMap with blurSamples ~16, or a tighter, higher-resolution PCF with a smaller radius than 3.2/2.7 at
   Engine.ts:114) and refit the sun shadow camera to the current room + a few metres indoors (set shadowsDirty).
2. (high) Interiors underexposed by ~1.5-2 stops at noon. Off-white walls (#efebe3 / #ede5d9) render ~100-116 sRGB:
   aspen x250 y500 = 115,105,100; la-rebuild x150 y420 = 115,108,104; desert-1118 x100 y400 = 104,93,88; rooms read
   muddy grey while the same rooms seen through glass at 21:00 are brighter (woodland-modern-night x200 y640 =
   209,195,179). The walk gain is a fixed lerp (Engine.ts:223: indoorGain 1.23 with probes / 1.39 without, x
   baseExposure). Metering (ExposureEffect) is built only with meter = q.tier==='high' (these shots were 'medium'),
   and even then its correction is clamped to 0.78-1.29 (~+-0.36 stop). Fix: meter on medium too, on interior
   luminance with window pixels excluded (e.g. clip above ~4x the median), widen the clamp in walk mode, target white
   walls at ~0.5-0.6 after tone mapping (~215-235 sRGB like a listing photo, windows slightly hot), and make sure the
   tone mapper has a highlight shoulder so windows roll off instead of clipping. Interim if metering is too costly on
   medium: raise the walk indoor gain by ~1-1.5 stops. Add a debug engine.settleExposure() that jumps exposureNow to its
   current target, and use it in captures instead of the formula in the recipe below.
3. (high) la-rebuild 'great' spawn (laRebuild.ts:258, pos [6.35, E+1.6, 1.9] -> target [8.6, E+1.05, -3.0]) stands
   right behind the black sofa (lsofa x 6.993, z 1, rot 90, len 2.6: its footprint starts ~0.2 m from the camera and
   runs ~2 m ahead). la-rebuild-interior.png: the lower third (y860-1328, x130-560) is an unreadable black sofa mass;
   bar stools cut at the left edge (x0-60 y790-1240), planter half cut at the right (x740-780 y690-940), rug only at
   the right (x500-780 y960-1100). Re-author it from a room corner, eye 1.4-1.6 m, aimed across the sofa front so rug,
   armchair and art are in frame.
4. (high) Ceilings are a dark, cool lid: woodland-modern x600 y330 = 73,71,77 vs the wall below x200 y330 =
   110,104,104; la-rebuild x200 y330 = 65,63,69 vs x150 y420 = 115,108,104; desert-1118 x450 y290 = 61,58,61. About a
   third darker in sRGB (over half in linear) and bluer than walls of near-identical albedo (#f4f2ed / #f1ece4), with
   a hard step at the junction; it fills the top quarter to third of every frame. The room probe is captured at
   floorY+1.3 (probes.ts), so down-facing ceiling normals mostly see the darker lower hemisphere. First check at
   runtime whether the baked lightmap is now applied to the 'ceiling' material (lightmaps merged after the QA build;
   inspect engine.lightmaps and the ceiling material's lightMap); if a home falls back, report it for the lightmaps
   owner and carry on. Fix: an interior floor-bounce term (interior-only HemisphereLight with a warm groundColor, or a
   per-room upward RectAreaLight scaled by floor albedo and sun); give 'ceiling' its own fill in
   RoomProbes.applyIntensity (it shares 1.28 with 'wallInt' today, so raising that cannot change the ratio); check
   whether walk-mode N8AO (post.ts setInterior: intensity 3.0, aoRadius 0.48, distanceFalloff 0.55) darkens the
   ceiling plane and lower it if so.
P2
5. (high) Light leaks at construction joints: beaded bright lines. woodland-modern-interior.png: whole wall/ceiling
   junction above the fireplace wall (x400-780 y390-440), down the inside corner left of the fireplace / beside the
   slider (x~398 y540-792), along the slider reveal (x325-335) and a short dotted run on the floor junction.
   desert-694-interior.png: sloped wall/ceiling seam (x340-780 y180-225) and the inside corner x~258 y470-790 (the
   window-jamb return x200-215 may be real sun on the reveal). Aspen dropped. Cause: sun-shadow leak where walls end
   flush against roof/ceiling with normalBias 0.025 and ~3 cm shadow texels (2048 px on medium); the IGN noise (1) turns
   it into beads. After 1, re-capture with accum.n >= 20; if a continuous line remains, close the shell in src/builder
   (walls.ts, roofs.ts, rooms.ts): extend exterior walls up into the roof/ceiling slab, run ceiling slabs out to the
   outer wall face with overlap at every junction and window reveal, overlap corners by the wall thickness; give
   roof/ceiling materials shadowSide = THREE.DoubleSide; normalBias ~0.01 and bias ~-0.0004. Check roof acne and
   terrace contact shadows. Receiver geometry changes can invalidate lightmap keys: confirm lightmaps still apply (or
   report that a rebake is needed; don't rebake yourself).
6. (medium) Sofas are near-black voids: woodland-modern x300 y950 = 4,4,4 and x450 y950 = 7,6,8; la-rebuild x400 y950
   = 7,6,6; aspen x100-200 y770 = 2-8; woodland armchair cushion x675 y920 = 41,38,41; no seams or arm highlights. Cause
   is the asset: the f_sofa GLB albedo (public/assets/models/f_sofa_1.webp) averages 23,15,8 sRGB and ignores the
   palette fabric colour (#e9e3d8 in light-oak). Tint/replace its base colour with the palette fabric when the asset
   model is used (src/furniture/catalog.ts fitModel/ASSET_MODELS), or at least lift albedo to ~#3a332d+, leather
   roughness 0.45-0.6 so arm rolls catch a highlight (sheen only if switched to fabric); check its normal map is bound
   and that furniture materials are in the probe/lightmap material set.
7. (medium) desert-1118 floor reads saturated terracotta at noon (73,38,23 at x600 y1050; 101,65,52 at x300 y1100) and
   tints the glass UI: the 'walnut' palette multiplies oak_floor by floorTint #b9906c (materials.ts:310, applied ~:571).
   Use a near-neutral warm tint (~#d6c6b2) or switch that palette to light_oak_floor; consider clamping floor albedo
   saturation. (Wall colour is fine; the dining globe is dia 0.45, not oversized.)
8. (medium) Spawn framing in two more homes. woodland-modern 'great' (woodland.ts:244, pos [1.6, E+1.6, -0.9] ->
   [-3.6, E+1.3, 2.4]): the floor-lamp shade (x530-690 y630-760) sits exactly over the firebox and its pole (x~600)
   runs down past y1160 in front of the armchair; flamp is at (-0.44, -0.26) beside the sofa end, ~4.4 m from the
   fireplace (-4.86, 1.35), just on the sightline: re-aim the view or move the lamp to the far side of the armchair.
   aspen 'great' (aspen.ts:622, pos [-1.25, 1.62, 1.75] -> [3.6, 1.2, -0.8], fov 70) frames the back of the sofa
   (x50-340 y690-840) across empty floor (x150-600 y780-1150) with the marble fireplace cut off at the left edge
   (x0-40); the furniture layout itself is correct (sofa rot 180 faces the fireplace; chairR, ~2.4 m behind the sofa in
   the image, faces the coffee table). Re-author to look across the conversation group toward the fireplace from beside
   the reading corner or the far side of the sofa, so sofa front, coffee table, both armchairs and fireplace are in
   frame. (qa-sweep re-aimed woodland 'kitchen'; keep that.)
P3
9. (medium) Flat black firebox: woodland-modern-interior x498-662 y710-775 (also visible x497-530 and along y760-775
   under the lamp shade). Modelling bug in src/furniture/procedural/storage.ts ~L362-364: the 'firebox shell' is a
   full six-sided box() although the comment says "all faces but the front opening"; its front face (z~+0.095) sits
   ahead of the rim (z~0.073-0.085) and plugs the opening, hiding the pebble bed (z<=+0.04) and flame rows (z~-0.02).
   Build the shell open at the front (drop the +Z face group, five planes, or a BackSide interior), give it a sooty
   charcoal/brick material (~#2a2623, roughness ~0.9) instead of m.blackMetal, and keep a faint ember glow so the
   recess reads with the fire off; optionally a glass front with a faint reflection.
10. (medium) desert-1118 kitchen (desert-1118-interior.png): the range hood (x405-510 y535-615) is a tapered box that
   stops mid-wall with no chimney (kitchen.ts makeKitchenRun ~L234-237: plaster frustum between 1.55 and 2.3 m): add a
   chimney/duct-cover box from 2.3 m up to the local ceiling (use roomCeilingAt), or a flush ceiling-insert option. The
   fridge/pantry column (x615-735 y520-830, ~L281) is a featureless grey slab: 3 mm reveals are sub-pixel and the bar
   pulls don't show; use 6-10 mm grooves or a normal-map shadow line and place pulls where pendants don't hide them.
   'walnut' cabinetry reads as grey stone: assets/tex/walnut_veneer/color.webp averages greige 137,126,114 with
   horizontal grain; rotate veneer UVs so grain runs vertically on tall doors and replace/tint the texture so it reads
   as mid-dark warm walnut. (The island already has a 0.30 m overhang with battens; only the black toe-kick strip on
   its seating face is a nit.)
11. (low) Pendants under vaulted ceilings use a fixed drop (dining-pend in desertThree.ts:430, drop 2.5, dia 0.45; its
   bottom lands ~0.5 m above the table): derive the drop from roomCeilingAt so the globe bottom sits 0.75-0.85 m above
   the tabletop.
12. View QA guard: src/test/viewspots.ts already finds walk spots closer than 0.45 m to floor items or walls and writes
   src/test/view-moves.json for tools/apply-views.mjs (it lists la-rebuild 'great' [6.35,1.9] -> [7.94,2.33], never
   applied), but only as a non-asserting report. Extend it into an asserting vitest over every home's walk views: cast a
   ray grid through the lower 60% of the frustum and fail when >~10% of rays hit geometry within 1.0 m, and fail when
   the room's focal object (fireplace / sofa group) centre is occluded or outside the frustum. On walk spawn, push the
   camera out of furniture AABBs inflated by ~0.6 m.
Out of scope: night lighting, foliage, exterior glass and room-light spill outside (followup-exterior-light),
landscape (followup-site-landscape), UI (followup-hud-polish), lightmap bake/runtime code (lightmaps; note for it:
fetchLightmapManifest() returns null silently on a version or shell-key mismatch, it should warn and QA should fail when
a home falls back), tour path generation (tour; but run src/nav tests since tours are built from views), photo mode.
Keep phone low within ~10% of today's fps/draw calls (perf-final re-profiles later).

Verify. Build, then capture before (an untouched build of main) and after into /tmp/cuby-shots/$TASK/{before,after}/
for all five homes' first walk view and kitchen view at 12:00, phone --q medium and desktop --q high, plus
--q low --phone for budget numbers; for 1 and 5 shoot both right after the jump and after accumulation. Recipe (snaps
exposure to its target, then waits for 20 accumulated frames; software GL runs at 0.1-0.4 fps):
```python
# acts.py <home> <outdir> [steps]  ->  --actions JSON for tools/view.cjs (it awaits async evals)
import json, sys
H, O = sys.argv[1], sys.argv[2]
steps = (sys.argv[3] if len(sys.argv) > 3 else 'interior').split(',')
S = ('(async()=>{const e=engine;await new Promise(r=>requestAnimationFrame(r));'
     'if(e.settleExposure)e.settleExposure();else{const iw=e.indoors&&e.nav.mode==="walk",a=e.probes&&e.probes.active'
     '?1.23:1.39;e.exposureNow=e.baseExposure*(iw?a+(0.88-a)*e.practicals:1)}'
     'for(let i=0;i<240&&e.post.accum&&e.post.accum.n<20;i++)await new Promise(r=>setTimeout(r,500));'
     'return e.post.accum?e.post.accum.n:-1})()')
# walk steps fall back to the home's first walk view
V = lambda q: ('engine.nav.jumpTo(engine.spec.views.find(v=>%s)??engine.spec.views.find(v=>v.mode==="walk"),'
               '{immediate:true})' % q)
STEP = {'interior': ('engine.setHour(12); ' + V('v.mode==="walk"'), 9000),
        'kitchen': ('engine.setHour(12); ' + V('v.id==="kitchen"'), 9000),
        'great': ('engine.setHour(12); ' + V('v.id==="great"'), 9000)}
A = []
for s in steps:
    js, ms = STEP[s]
    A += [{'eval': js + '; 1'}, {'wait': ms}, {'shot': f'{O}/{H}-{s}-moving.png'}, {'eval': S},
          {'shot': f'{O}/{H}-{s}.png'}]
print(json.dumps(A))
```
```bash
cd live && npx tsc -b && npx vite build --outDir /tmp/cuby-dist/$TASK --emptyOutDir
xvfb-run -a -s "-screen 0 1600x1000x24" node ../tools/view.cjs --dist /tmp/cuby-dist/$TASK --home $H --view hero \
  --phone --q medium --settle 8000 --fps 300 --json $O/$H.json --actions "$(python3 acts.py $H $O interior,kitchen)"
```
Re-sample the pixel values quoted above (python3 + PIL, 5x5 means) and report before/after numbers: walls should land
~200-235, ceilings within ~10% of the walls, sofas showing texture and highlights. Look at every image yourself;
gemini-qa "does this look like a professional real-estate listing photo of this room? what looks CG?" and fix what it
rightly flags. Run npx vitest run src/engine src/builder src/furniture src/nav src/test plus your new tests; regenerate
only goldens you intend to change (materials, builder geometry, furniture) and list them.
