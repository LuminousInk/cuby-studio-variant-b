TASK=followup-exterior-light. Read tools/agents/COMMON.md first and follow it.
Goal: exteriors that light like a real twilight / golden-hour architectural photo: at night, trees are dark silhouettes
(or uplit), roof edges and soffits fall into darkness, dark siding keeps its form under a faint moon, and warm graded
interiors spill light onto terraces and planting; by day, glass reflects sky, trees and landscape. Every home should
open in flattering light. The causes below were verified in code by the visual QA; fix causes, not symptoms. Work in
priority order (P1, P2, P3); if time runs out, list what is left precisely in the report.

Evidence: visual-QA captures /tmp/cuby-shots/qa/<home>-{hero-initial,hero-golden,aerial,night}.png (night = 21:00 from
spec.views[0]; iPhone-13 frame 780x1328 px, ?q=medium; coordinates below are in those pixels; desert-694 =
model/homes/desertOne.ts, desert-1118 = desertThree.ts). Built from main e93a557 (10:17 UTC), before the lightmaps, tour,
ux-motion and "Painted metal cladding/roofs: satin dielectric coat" commits, and shot 2-3 frames after each jump at
0.1-0.4 fps (unconverged accumulation = the look while moving or dragging the hour slider). Re-capture on your own build
first (recipe at the end) and drop anything that no longer reproduces. followup-interior-photo may run in parallel and
edits Engine.ts exposure/shadow code: keep your Engine changes local to applyHour, the room/night lights and env.

P1
1. (high) Self-lit foliage at night. la-rebuild-night.png left tree x50-280 y380-600 has leaf pixels ~64/255 (p90) vs
   lit-side stucco ~37-41 (right tree x630-780 y430-700); woodland-modern-night top tree x400-680 y360-500;
   desert-1118-night x0-180 y330-560; desert-694 (~58,68,55) and aspen likewise; leaf mean ~(49,70,63), flat
   cyan-grey-green against the navy sky. Cause: specimenTrees.ts:217 treeBatch() foliage emissive 0xffffff,
   emissiveIntensity 0.07, emissiveMap = leaf map; coastal.ts:352-354 the same at 0.065; nothing in Engine.applyHour
   changes it, and sky.ts lookFor() raises exposure to 3.15 at night, amplifying it. Fix: in applyHour scale every
   foliage material's emissiveIntensity by daylight (base * smoothstep(elevation, -4, 10)); better, replace the emissive
   with a back-lit translucency term in onBeforeCompile driven by the sun (or moon) light colour, zero after sunset.
   Optionally one or two landscape uplights (src/engine/landscapeLights.ts) on the hero tree.
2. (high) Interior room light shows on the outside of the shell. Thin glowing vertical hairlines on facades:
   woodland-modern-night x~385 from the roof (y~507) to the deck, right on the wood / black-siding joint, and x~502
   y497-645; la-rebuild-night x~469 y555-740 and x~552 y555-637 on the stucco; desert-1118-night x~401 and x~473 on the
   wood siding, from the roof down. Eave/soffit undersides glow cream along their whole length: woodland-modern
   x95-525 y490-515 plus the gable rake x655-750; la-rebuild x200-780 y535-565 (and it stair-steps: aliased);
   desert-694 the whole roof rim x95-690 y490-500. The golden shots from the same cameras are dark there. (Aspen's
   dashes sit right above lit windows and may be real spill; leave them.) Cause: room PointLights have castShadow off,
   distance min(15, sqrt(area)*2.25), decay 1.75 (Engine.ts ~L709), so every exterior surface in range whose normal faces
   the light is lit: soffits (facing down) and the side faces of wall-segment ends and trim at joints. Fix: keep exterior
   shell materials (cladding, stucco, fascia, soffit, roof, trim) out of the room lights, e.g. material.defines
   .SHELL_EXTERIOR = '' plus an onBeforeCompile that wraps the NUM_POINT_LIGHTS loop in lights_fragment_begin in
   #ifndef SHELL_EXTERIOR (or pass each light's room box as a uniform and zero it outside); shorten the range to
   ~sqrt(area)*1.2 with decay 2. Check (don't assume) whether wall-segment or partition ends reach the facade at
   material joints.
3. (medium) Env light does not dim at night. sky.ts captureEnvironment() fixes scene.environmentIntensity at 2.1 and
   Engine sets glass.envMapIntensity = environmentIntensity * 1.28 (~L661-664) at every hour, so metal edges, fascia
   and glass keep day-level reflections: a uniform bright line along every roof fascia/eave with no fixture
   (la-rebuild-night y~560-570, woodland-night both roof edges y~490-525, desert-694-night roof outline y~490-500; same
   area as 2 - find out which of env reflection vs room lights makes each line), while walls between lit panes are
   flat navy. Some panes clip: la-rebuild-night small window x495-530 y630-670 ~241-243, right window x590-725 ~232-237,
   woodland door sidelight x540-580. Fix: scale environmentIntensity and glass envMapIntensity by daylight in applyHour
   (e.g. 2.1 * mix(0.15, 1, daylight)), keeping a dim night sky so roofs and metal still get a faint specular edge; keep
   window luminance below the tone-map shoulder at exposure 3.15 so small lit panes keep their interior detail.
4. (medium) Dark siding goes to pure black at night: woodland-modern-night black board-and-batten volume x385-730
   y500-760 median (1,1,3), 14.5% of the y380-1060 band <= 4/255, board texture and roof/wall edge gone; aspen-night
   dark siding x180-245 median (1,3,7) and x330-360 (3,4,8) (y580-680; x640-700 is the lit grey panel, fine);
   la-rebuild stucco a flat even navy (~32,40,49) with no modelling. Night fill is only nightFill = AmbientLight
   '#a5bad7' 0.10 (Engine.ts:85, set ~L648). Fix: after dusk reuse this.sun as a weak moon (colour ~#9fb6e0, intensity
   ~0.25-0.35, from a moon direction, same static shadow map; set shadowsDirty when it switches) plus the dim night env
   from 3; optionally clamp dark siding albedo to >= ~0.04-0.05 linear. Art direction more than a defect: keep it subtle.
5. (medium) desert-1118 opens at dusk: desert-1118-hero-initial.png, the first frame users see, is a muddy monochrome
   orange-red image: saturated red-brown facade, near-black foreground lawn y870-1060, orange-glowing grass tufts, and
   the bollard blows the walk into a white wedge x330-445 y745-795. desertThree.ts site.sky: 'dusk' (sunElevation 6)
   maps through hourForSky() to hourForElevation(2); the other homes open at 'golden' or 'day'. Change it to 'golden'
   (consider sunElevation ~10-12) or retune dusk so the foreground is not crushed, and cap bollard intensity/distance at
   dusk (landscapeLights.ts). Aspen opening at 'day' (12.5 h) with light-grey cladding is by design, not a bug.
P2
6. (medium) Night interiors seen through the glass are evenly lit cream boxes: woodland-modern-night walls behind the
   slider 180-209 (x200-250 y640), right windows 197-217 (x560-660 y650-680), a lamp visible but no pools or falloff;
   la-rebuild-night near-clipping panes (see 3); aspen-night every room on both floors the same flat glow; nothing
   outside is lit by them. Light night interiors mainly from practicals (lamps, pendants, sconces as point/spot lights
   with physical falloff), scale the baked/probe interior contribution down at night so walls fall off away from the
   fixtures, and add cheap spill under the big openings (an unshadowed spot / RectAreaLight aimed out and down, or a
   warm projected decal on terrace and planting). Add a faint sky reflection on the glass.
7. (medium) Glass reads as matte grey-blue panels by day: la-rebuild-hero-initial right window x590-725 y625-710 and
   small window x495-530 near-uniform grey-blue, window bank x235-390 y635-710 only a dim interior; woodland-modern
   sliding door x170-325 y615-750; desert-694 windows x260-465 y610-705: a grey veil, no reflection of the trees beside
   them, the landscape or a sky gradient. Engine.updateSkyEnvironment sets glass.envMap = scene.environment (sky-only
   PMREM). Fix: per home, after vegetation has loaded, capture a static CubeCamera once from in front of the main facade
   with terrain and planting visible, PMREM it, and use it as the glass envMap with box-projected parallax correction to
   the house bounds (port the GLSL from three's webgl_materials_envmaps_parallax example or drei's useBoxProjectedEnv,
   MIT; no new deps); ior 1.5, low roughness for a strong Fresnel; dim the transmitted interior slightly so reflections
   dominate at grazing angles. Tint/scale it with the hour (3) rather than re-capturing every hour.
8. (low/medium) Aliasing and foliage stipple. Night canopies break into hard binary ~2 px clusters
   (woodland-modern-night x400-680 y360-500, la-rebuild-night x50-280 y380-600); the eave line from 2 stair-steps;
   brass pendant rims sparkle (desert-1118-interior x420-475 y630-645, x592-655 y635-652). Causes: post.setLight() calls
   accum.reset() on every setHour and accumulation never runs while moving; medium renders at maxDpr 1.5 upscaled to
   the 2x screen; MSAA resolves the HalfFloat HDR buffer before tone mapping and SMAA is only added when samples === 0
   (post.ts:204); low tier is alphaTest-only (0.34-0.40); alphaToCoverage is already on with MSAA
   (specimenTrees.ts:216, coastal.ts:351). Fix: SMAA (or FXAA) after tone mapping even with MSAA (measure cost);
   coverage-preserving leaf mipmaps (rescale alpha per mip so coverage at alphaTest matches level 0; build the mip chain
   at load) or alphaHash on low; specular AA on small metals (roughness = max(roughness, length(fwidth(normal))*0.5) in
   onBeforeCompile, or clamp brass/chrome roughness >= 0.3); optionally a soft far-crown impostor LOD beyond ~40 m.
P3
9. (low) Roofs read as cardboard massing from above: aspen-aerial roofs x220-730 y600-830 are uniform matte taupe
   planes with no coping, seams, drains, vents or equipment; la-rebuild's roof shows only faint stripes; desert-694's
   porch awning x290-510 y645-745 is a bright flat off-white placeholder slab. Re-check after the satin-coat commit;
   then give roofs a standing-seam (~0.45 m) or membrane material with a tiling normal and a world-space
   grime/roughness variation mask, thin metal coping on roof edges, a few instanced rooftop items per home (vent stacks,
   condenser, skylight curbs), and the 694 awning a fabric or corrugated-metal material with a normal map
   (src/engine/materials.ts, src/builder/roofs.ts; CC0 textures via assets-pipeline, <= 1024 px webp).
Out of scope: terrain, ground, rocks, lawn, paths, ocean (followup-site-landscape); daylight interior exposure,
ceilings, shadow kernel, joint leaks, furniture (followup-interior-photo); UI (followup-hud-polish); lightmap
bake/runtime (lightmaps), photo-mode's path tracer (photo-mode). Keep phone low within ~10% of today's fps/draw calls
(perf-final re-profiles later).

Verify. Build, then capture before (an untouched build of main) and after into /tmp/cuby-shots/$TASK/{before,after}/
for all five homes: hero-initial, golden 17.5, dusk 19.5, night 21 and 22, aerial; phone --q medium and desktop
--q high, plus --q low --phone for budget numbers. For 8 shoot both right after the jump and after accumulation.
Recipe (snaps exposure to its target, then waits for 20 accumulated frames; software GL runs at 0.1-0.4 fps):
```python
# acts.py <home> <outdir> [steps]  ->  --actions JSON for tools/view.cjs (it awaits async evals)
import json, sys
H, O = sys.argv[1], sys.argv[2]
steps = (sys.argv[3] if len(sys.argv) > 3 else 'golden,dusk,night,night22,aerial').split(',')
S = ('(async()=>{const e=engine;await new Promise(r=>requestAnimationFrame(r));'
     'if(e.settleExposure)e.settleExposure();else{const iw=e.indoors&&e.nav.mode==="walk",a=e.probes&&e.probes.active'
     '?1.23:1.39;e.exposureNow=e.baseExposure*(iw?a+(0.88-a)*e.practicals:1)}'
     'for(let i=0;i<240&&e.post.accum&&e.post.accum.n<20;i++)await new Promise(r=>setTimeout(r,500));'
     'return e.post.accum?e.post.accum.n:-1})()')
V = lambda q: 'engine.nav.jumpTo(engine.spec.views.find(v=>%s)??engine.spec.views[0],{immediate:true})' % q
STEP = {'golden': ('engine.setHour(17.5); ' + V('true'), 6000), 'dusk': ('engine.setHour(19.5)', 6000),
        'night': ('engine.setHour(21)', 6000), 'night22': ('engine.setHour(22)', 6000),
        'aerial': ('engine.setHour(17.5); ' + V('v.id==="aerial"'), 8000)}
A = [{'shot': f'{O}/{H}-hero-initial.png'}]
for s in steps:
    js, ms = STEP[s]
    A += [{'eval': js + '; 1'}, {'wait': ms}, {'shot': f'{O}/{H}-{s}-moving.png'}, {'eval': S},
          {'shot': f'{O}/{H}-{s}.png'}]
print(json.dumps(A))
```
```bash
cd live && npx tsc -b && npx vite build --outDir /tmp/cuby-dist/$TASK --emptyOutDir
xvfb-run -a -s "-screen 0 1600x1000x24" node ../tools/view.cjs --dist /tmp/cuby-dist/$TASK --home $H --view hero \
  --phone --q medium --settle 8000 --fps 300 --json $O/$H.json --actions "$(python3 acts.py $H $O)"
```
Re-sample the quoted pixel values (python3 + PIL) and report before/after: foliage darker than lit walls at 21:00, no
facade hairlines or glowing soffits, dark siding above ~8/255 with visible boards, no pane above ~235. Look at every
image yourself; gemini-qa the night and golden heroes ("does this read as a real twilight / golden-hour architectural
photograph? what looks CG?") and fix what it rightly flags. Run npx vitest run src/engine src/landscape src/builder;
regenerate only goldens you intend to change (materials, landscape) and list them.
