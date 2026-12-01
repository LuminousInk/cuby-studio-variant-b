TASK=stills-3. Read tools/agents/COMMON.md, tools/stills/README.md, docs/borg/render-recipes.md and tools/agents/studio-renders-2.md first.
Runs AFTER furniture-populate-3 and AFTER the panorama batch has finished (CPU heavy; the orchestrator sets panorama-batch to merged). Owner: "the gallery renders look so bad", "as good as UE5".

## Do
1. RE-RENDER every gallery and hero still of every public home (hero, material, dusk, day, great room, kitchen, primary and any existing ones listed in site/demo/public/studio/img/manifest.json and
   live/public/assets/landing and presentation) with the FINAL furniture, design packages and colour defaults, using tools/stills with the render recipes (sky, haze, light, depth of field, grade).
   Output sizes as today (720, 1200, 2400 wide WebP), same file names, so nothing else changes. Resumable, CPU only, `nice -n 10`, at most 3 threads, each render under
   `flock /home/user/wt/night/cpu-heavy.lock`. Total budget about 2 hours.
2. ADD customisation proof: for each home two extra great-room stills in two DIFFERENT design packages (and one exterior in an alternative cladding colour) so the Studio gallery can show "change
   anything" (add them to the manifest with clear names; do not change the site pages, another task does).
3. ART-DIRECT every image at 100 percent and at thumbnail size: noise and fireflies, blown windows, plastic or blocky furniture, wrong scale, floating objects, harsh specular, flat light, dull skies,
   toy-like planting. Re-render or adjust until each is good; judge with tools/gemini-qa.mjs when it answers (it often 429s; then your own critique). Keep a contact sheet per home.
4. In-app stills too: live/public/assets/landing/*.webp (stacked 1440x810) and live/public/assets/presentation/*still*.webp use the same renders where they exist; update them and check the app's
   landing and gallery still look right (artifact budget: same sizes or smaller; hard limits 511 files and 256 MB).
5. LA Rebuild (private): re-render its stills for the PRIVATE build only (never in public assets, site folder or any public manifest).

## Constraints
- Artifact only: no network at runtime, no WASM, no deploys, no pushes. Do not touch UI code, furniture/staging/catalog, or the engine; this task changes image assets, manifests and tools/stills only.

## Acceptance
- /tmp/cuby-shots/stills-3/: contact sheets per home (before and after), the render time table, the list of replaced files with sizes, remaining weaknesses stated plainly. tsc, vitest, build green.
