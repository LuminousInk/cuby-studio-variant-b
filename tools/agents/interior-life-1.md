TASK=interior-life-1. Read tools/agents/COMMON.md and tools/agents/furniture-common.md first. Runs AFTER furniture-populate-3 and ui-sheet-fix-2.
Owner reference: docs/references/arcware/house-configurator-1.jpg and -2.jpg ("It looks very good, I want this"): soft long sun patches on floors, glossy leather and linen, warm wood and concrete,
animated fireplace flame, a TV with a dark reflective screen, leaning framed art, a rug, sunlit forest and water through full-height glass.

## Do
1. FIREPLACE. For every home with a fireplace or fire pit (check the specs and furniture decor pack hearth pieces): an animated flame (cheap shader card or two crossed cards with a procedural
   noise flame, additive, soft), flickering warm point light with a small radius (reuses the light pool, never more than one extra light per view), ember glow on the hearth, subtle
   heat shimmer is NOT needed. Off when the fireplace is not visible or the tab is hidden; cost near zero when off; works at night, golden hour and midday (dimmer in daylight).
2. TV AND SCREENS. A dark glossy TV (slightly reflective, soft vignette of room reflection using the existing reflection probe), optional subtle ambient-art mode (a still, softly lit artwork
   from our own procedural art, never copyrighted images) on a Frame-style TV in styles where the recipes use it.
3. ART, MIRRORS, GLASS. Check framed art, leaning art, mirrors (rim + dark reflective glass using the probe), glass partitions and windows: clean reflections, no flat black mirrors, no
   plastic-looking frames; art textures are our own generated abstracts.
4. SUN PATCHES AND MATERIALS. Check the baked lightmaps and live light give long soft sun patches through glass on floors at golden hour and morning; glossy leather and linen sheen; warm wood
   grain; concrete plaster; adjust material parameters (roughness, sheen, clearcoat) per recipe, not per room.
5. BAKED GI COVERAGE. List which rooms of each public home are covered by baked lightmaps and which fall back to live light; for the main living room of each home produce a Cycles lightmap
   bake with sun patches through the glass (reuse tools/bake-lightmaps and the LA Rebuild pipeline; CPU, `nice -n 10`, at most 3 threads, under
   `flock /home/user/wt/night/cpu-heavy.lock`, one bake at a time) and show before and after crops. Keep the artifact within budget (511 files, 256 MB; each lightmap pair about 0.8-1.0 MB).
   NOTE: the overnight panorama batch holds `/home/user/wt/night/cpu-heavy.lock` for HOURS. Never wait on it: take the lock with `flock -w 300`; if you cannot get it, SKIP the bake, say so plainly in your report, and finish everything else (fire, TV, art, materials, validator).
6. Walk every main room at phone and desktop size and fix what looks fake (floating, blocky, flat, harsh specular). tools/qa/interior-validate.mjs must stay at zero errors.

## Constraints
- Artifact only: no network at runtime, no WASM, no deploys, no pushes. Public build must not contain LA Rebuild data. Frame time and draw calls unchanged when the fire is off; at most +2 percent when on.
- Do not touch groundMaterial/post/quality, the UI chrome, or the site folder.

## Acceptance
- /tmp/cuby-shots/interior-life-1/: before/after for each home's living room and any room with fire/TV/art (phone and desktop, day and golden hour), fire on/off frames, the lightmap coverage table,
  bake timings. Judge against the two reference screenshots and say plainly where it still falls short. tsc, vitest, build green; the validator at zero errors.
