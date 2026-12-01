TASK=studio-renders-2. Read tools/agents/COMMON.md first and follow it. Start ONLY after studio-renders-1 has merged (it provides
tools/stills/*, shots.json and the img manifest); build on it, do not redo it.

## LATEST USER DIRECTIVE (highest priority, overrides anything below)
"Don't make the sky look overcast, make it look as good as if it was rendered in UE5." Target the look of an Unreal Engine 5
archviz still: SkyAtmosphere + Volumetric Clouds + Lumen GI + exponential height fog + cinematic post.
- SKY: never grey, flat or overcast. A clear, deep, saturated gradient (rich blue at zenith, warm peach/amber at the horizon for
  golden hour; deep indigo to orange at dusk), 20-45% sculpted cumulus/cirrus with lit edges and sun-side rim light, a visible
  sun disk with glare/bloom, god rays through trees/haze when the sun is low, long raking shadows. Cloud shapes must be
  volumetric (not a flat texture): Blender Nishita sky (sun elevation 5-12 deg golden, size ~0.5 deg, air ~1-1.5, dust ~0.4-1.2,
  ozone ~1, altitude 50-100 m) plus a volumetric cloud layer (noise-driven Principled Volume in a bounded slab or alpha cloud
  cards lit by the sun), or a CC0 Poly Haven clear-sky HDRI with sun for the base plus the cloud layer. Add depth haze (world
  volume scatter, anisotropy ~0.6, density ~0.001-0.003) so hills recede in layers.
- LIGHT: warm key, cool fill, strong contrast with protected highlights (AgX/Filmic high-contrast look or a custom ACES-like curve),
  saturated warm highlights, slightly teal shadows, bloom/glare on the sun and bright glass (compositor Glare), subtle vignette and
  film grain, DOF about f/4 with foreground blur on planting.
- MEASURE IT: report, for every exterior still, the sky region's mean HSV saturation (>= 0.30 outside dusk), blue dominance,
  zenith-to-horizon luminance gradient, cloud coverage, and the std of sky luma; reject and re-render any still whose sky reads
  as flat/grey. Look at every image yourself, side by side with Variant A (/tmp/cuby-shots/ref-varA) and describe what a UE5
  shot would have that ours lacks.
- Interiors must show the SAME clear sky and sun through the windows (sun patches on floors, warm bounce).
- Be honest in your report about what geometry/modeling limits stop it from looking like UE5 Nanite assets, and what you did to
  hide them (composition, depth of field, planting, haze).

## Context
The user: "Why do the gallery renders look so bad". Two layers:
1. The live /studio/ gallery still shows the OLD real-time captures (site/demo/public/studio/img/fallback/*).
2. studio-renders-1's new Cycles batch (/tmp/cuby-shots/studio-renders-1/*-contact.jpg: left = ours, right = Variant A) is better
   (real GI, soft shadows, photographic interiors) but NOT yet at Variant A's bar. Gaps seen in the contact sheets:
   - LANDSCAPE (biggest): ground is a bare, flat, grey-green plane with a few blades; no dense layered planting; trees are sparse
     and cut-out; no hills receding into haze; the house "sits on" the ground. Variant A: lush foreground shrubs/grasses/flowers,
     meandering gravel paths, terraced ground, 3-4 layers of hills with aerial perspective, big framing trees.
   - SUN/SKY: our "golden hour" reads overcast (grey-blue sky, soft flat light, weak shadows). Variant A: low warm sun (8-15 deg),
     long raking shadows across the lawn, warm rim light on cladding, peach/teal sky. Our dusk is near black; Variant A's dusk keeps
     a lit sky, warm window glow and readable cladding.
   - INTERIORS: clean but washed-out white boxes; no sun patches or warm bounce; window views are blank; little staging life.
     Variant A: strong low sun patches on warm oak floors, ocean/hillside through glass, layered accessories, warm palette.
   - CAMERA: ours are straight-on elevations; Variant A uses 3/4 views with a foreground element and depth.
Root cause of the landscape gap: Variant A has a real site-dressing pipeline. The user's repo is READ-ONLY at
/home/user/luminousink/5686g (branch cuby-studio-variant-a, folder studio/): src/engine/site/{site.ts,terrain.ts,hillside.ts,trees.ts,
ornamental.ts,grass.ts,grassField.ts,gravelPaths.ts,groundMaterials.ts,coastalLayout.ts,coastalLots.ts,coastalPlanting.ts,ocean.ts},
tools/cycles/render.py (how it exports and lights), src/ui/galleryShots.ts (camera/time choices per shot). NEVER modify that checkout.

## Do
1. Port Variant A's SITE DRESSING for still renders (planting scatter with density falloff from the house, ornamental beds,
   gravel paths, terraced/graded terrain, layered distant hills, ocean where the lot has a view). Adapt placements to our
   homes' lots (live/src/landscape, HomeSpec site data); reuse our CC0 plant models and add CC0 plants if needed (Poly Haven
   models/textures, confirm license on the primary page, record in a credits file). Dress the STILL scene (export + Blender
   instancing) first; if the same dressing can improve the real-time app cheaply (phone budgets!) list it as a follow-up, do not do it here.
2. Lighting: low warm sun by default for golden shots (elevation 8-15 deg, azimuth chosen so shadows rake across the lawn toward the
   camera side), proper sky (HDRI + sun disk), warm/cool split, haze by depth. Dusk: keep sky luminance, warm window/lantern glow,
   exposed cladding; no crushed blacks.
3. Interiors: sun patches through glass, warm bounce, window views (hills/ocean) via the same HDRI + dressed terrain, warmer palette
   grade, accessory density matched to Variant A's rooms.
4. Cameras: 3/4 front and garden views with a foreground element (shrub, rock, path edge) and visible depth layers; keep verticals level.
5. Re-render the 5 heroes, 5 pairs and all gallery shots in priority order (heroes first), resumable, nice -n 10, <= 3 threads,
   commit batches as they finish. Re-derive the in-app landing frames (live/public/assets/landing/<home>.webp, 2 stacked 1440x810 frames).
6. Update the manifest/captions; keep file budgets (2400 <= 380 KB, total <= 22 MB). No LA Rebuild.

## Acceptance
- New contact sheets next to Variant A (same layout as before). The bar: a stranger would take them for photographs of a real
  hillside home; dense layered landscape; warm low sun with raking shadows; no flat plane; dusk readable; interiors with sun patches.
- Blind comparison old-stills vs new-stills vs Variant A (Gemini quota permitting; report honestly) and per-image notes.
- Timing per still, CPU bounded, resumable. tsc/vitest/build green. Do not deploy; the orchestrator deploys.
