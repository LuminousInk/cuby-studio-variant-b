TASK=panorama-pipeline-1. Read tools/agents/COMMON.md, docs/borg/render-recipes.md and tools/stills/README.md first. Runs IN PARALLEL with furniture-populate-3 (which is still integrating the final furniture and design packages): build the pipeline, the stations file, the viewer and the batch script now and prove them on the staging that main has today; the orchestrator runs the full batch only after furniture-populate-3 has merged, so keep everything staging-agnostic (it re-exports the scene from the app at batch time).
Owner: "It should look as good as Shapespark, if needed you can do prerendered 360 bakes." Today the 360 photo tour has only two 1280x640 panoramas per home (soft). Build a proper
Cycles-rendered 360 tour: 5-6 stations per home at 4096x2048, a refined viewer, and a batch script that renders them unattended.

## Facts
- Existing: tools/render-panoramas.py (Cycles on app scene exports), tools/render-presentation.cjs (drives the app to export scenes), tools/stills/ (bpy Cycles + OIDN, catalog.mjs,
  atmosphere.py, README.md), live/src/ui/PhotoSphere.tsx (viewer), Presentation.tsx and presentationCatalog.json / presentationData.ts (the "360 photo tour" panel), assets under
  live/public/assets/presentation/*pano*.webp. Timing on this 4-core box with 3 threads, CPU Cycles: a 1280x720 still with 8 samples + OIDN takes about 45 s; a 4096x2048 equirect with 24-32 samples + OIDN should
  take about 5-12 min. Budget the whole batch (all homes) at no more than 5 hours.
- Artifact limits (hard): 511 files and 256 MB per version, 64 MB and 255 entries per publish; today about 300 files and 115 MB before furniture. Panorama budget: ONE file per station,
  at most 33 files, at most 18 MB in total (about 0.5 MB each at WebP quality 78-82; tune quality per image).

## Do
1. STATIONS. tools/panos/stations.json: for every public home and the private LA Rebuild home (private build only) 5-6 stations placed by rule from the HomeSpec (room centres or the authored
   Walk in views, eye height 1.55 m, never inside furniture, with a clear view): great room, kitchen/dining, primary suite, primary bath (or best bath view), one more bedroom or office, and an
   exterior terrace/deck or entry. Name each station quietly ("Great room", "Kitchen", ...). Golden-hour variant only for the great room of each home if time allows.
2. RENDER PIPELINE (extend tools/stills; reuse docs/borg/render-recipes.md): export the scene from the app with the DEFAULT design package and finishes (use the app's exporter, as the stills
   do), equirectangular Cycles camera, Nishita sky and sun for the time of day, window portals, light tree, adaptive sampling, OIDN with albedo and normal guides, AgX filmic with a subtle
   grade and bloom, 4096x2048 output, seam and zenith/nadir sanity checks (left and right edges match, no camera body), WebP encode. CPU only, `nice -n 10`, at most 3 threads, under
   `flock /home/user/wt/night/cpu-heavy.lock`. Resumable per station via a manifest with input hashes, so a restart never redoes finished stations. Time per station logged.
3. VIEWER (PhotoSphere.tsx and the 360 photo tour panel). Smooth inertia drag, pinch zoom limits, gyroscope look on phones when permitted, keyboard on desktop; progressive load (a blurred
   low-res placeholder generated at build time from the pano header or an inline tiny blur, then the 4k); slow soft crossfade or dolly-blend between stations (use the ui-motion tokens if they
   have merged: live/src/ui/motion.tsx); dispose textures when leaving a station; NO floating pins on the panorama (the owner dislikes floating UI): stations are chosen from a thin caption row
   (room names) at the bottom plus swipe/arrow keys; a quiet "Walk here in 3D" button jumps to the live scene at that station. Works with any subset of panoramas present (manifest driven: only
   stations whose files exist are offered; falls back to the old panoramas until replaced). Phone memory: one 4k texture at a time.
4. SAMPLES AND DOCS. Render ONE station per home (a great room each) at full quality as proof, view every image at 100 percent (noise, fireflies, seams, window blow-out, plastic surfaces,
   wrong scale), tune settings, and record per-station timing. Do NOT run the whole batch: write tools/panos/run-batch.sh that renders all remaining stations resumably in the background
   (detached-friendly, logs to /tmp/cuby-shots/panorama-pipeline-1/batch.log, skips finished ones, copies finished files into live/public/assets/panos/<home>/<station>.webp and updates
   live/public/assets/panos/manifest.json atomically) and documents the estimated total time. The orchestrator will run it overnight.
5. Gemini or self art-direction review of the samples (blown windows, noise, scale, style); fix what you can in the pipeline.

## Constraints
- Artifact only: no network at runtime, no WASM, no deploys, no pushes. Public build must not contain LA Rebuild data or panoramas of it (put its manifest in the private build only).
- Do not touch groundMaterial/post/quality or the UI chrome beyond the 360 panel and PhotoSphere; do not touch the site folder.

## Acceptance
- /tmp/cuby-shots/panorama-pipeline-1/: the six proof panoramas (full size and 100 percent crops), the viewer on phone and desktop (drag, zoom, transition frames, caption row), timing table,
  estimated batch hours, size estimate against the 18 MB budget. tsc, vitest, build green; tools/qa-journey.cjs passes.
