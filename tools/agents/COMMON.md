# Cuby Studio — Variant B: rules for coding agents

You are one of several agents improving **Cuby Studio Variant B**, a photoreal real-time WebGL home configurator + editor
for Cuby homes in Pacific Palisades (hillside lots above the Pacific). Goal of this round: make it look and feel as
polished as Shapespark / a luxury product configurator by **leaning on proven open-source projects** instead of
reinventing them. You work alone in your own git worktree (your current directory); other agents work in parallel in
other worktrees on other features. Do your task completely, verify it, and finish with a short report.

## Project
- `live/` — the app. Vite 8 + React 19 + TypeScript (strict, `verbatimModuleSyntax`: type-only imports must use
  `import type`) + three.js r187 (WebGLRenderer) + `postprocessing` 6.39 (EffectComposer) + n8ao + three-mesh-bvh +
  three-gpu-pathtracer (photo mode).
  - `src/engine/` Engine.ts (render loop, time of day `setHour`, quality tiers in quality.ts, post.ts, sky.ts, probes.ts,
    materials.ts, models.ts = CSP-safe glTF loading), `src/builder/` (procedural house from a HomeSpec),
    `src/landscape/` (terrain.ts hillside + ocean, vegetation.ts, coastal.ts procedural palms etc., lawn.ts),
    `src/furniture/` (procedural furniture + CC0 models fitted to them), `src/nav/` (orbit / walk / plan navigation),
    `src/ui/` (React UI, white-on-liquid-glass styling), `src/editor/`, `src/model/` (HomeSpec types in spec.ts,
    homes in `model/homes/*.ts`, layout lint in lint.ts), `src/test/` (vitest suites incl. golden geometry snapshots).
- Already-installed dependencies you may use (do NOT run npm install; node_modules is shared by all agents):
  three, postprocessing, n8ao, three-mesh-bvh, three-gpu-pathtracer, fflate, react, react-dom,
  `@takram/three-atmosphere` 0.19, `@takram/three-geospatial` 0.9, `@takram/three-clouds` 0.7, `camera-controls` 3.1,
  `@dgreenheck/ez-tree` 1.1, `konva` 10 + `react-konva` 19, `jspdf` 4. Use the vanilla (non-React-Three-Fiber) APIs.
  If you truly need another package, say so in your report instead of installing it.

## Hard constraints
1. It ships as a claude.ai artifact under a strict Content-Security-Policy: no WebAssembly, no `eval`/`new Function`,
   no fetch of `data:` URLs, no network at runtime except same-origin relative files that are part of the build.
   Bundle textures/data as files in `live/public/assets/...` (fetched by relative URL) or generate them at runtime.
2. Phone first. It must stay smooth on a mid-range phone at the `low`/`medium` tiers; expensive effects only on `high`
   (see `src/engine/quality.ts`; `?q=low|medium|high` forces a tier). Measure frame triangles/draw calls before and after.
3. Keep every existing feature working (orbit/walk/plan views, time-of-day slider, design panel finishes, editor,
   photo mode, collection browser). Don't change code outside your task's scope unless it is a necessary small hook.
4. `npx tsc -b` must be clean. Tests: run the suites relevant to what you touched (`npx vitest run <paths>`). Golden
   snapshot tests (`src/test/golden/*.json`, created when missing) may change ONLY where your change intends it: then
   delete those specific golden files, re-run to regenerate, and list them in your report.
5. Never run git commands that change history or remotes (no commit/push/reset/checkout/rebase); the orchestrator merges.
   Never print environment variables or secrets.

## How to verify (do this, and look at the images yourself)
```bash
cd live
npx tsc -b
npx vite build --outDir /tmp/cuby-dist/$TASK --emptyOutDir
# headed Chromium (software GL) on a virtual display, page inside the same sandboxed iframe + CSP as the artifact viewer:
xvfb-run -a -s "-screen 0 1600x1000x24" node ../tools/view.cjs --dist /tmp/cuby-dist/$TASK --home woodland-modern \
  --view hero --phone --q low --settle 6000 --fps 300 --shot /tmp/cuby-shots/$TASK-hero.png
#   prints JSON: ready, load stages, console errors/CSP violations (log), fps, frame {calls, triangles}
#   --q high (and no --phone) for the desktop high tier; homes: woodland-modern, aspen, la-rebuild, desert-694, desert-1118
#   views per home are in its spec (e.g. hero, front, aerial, great, kitchen, primary); jump with
#   --actions '[{"eval":"engine.nav.jumpTo(engine.spec.views.find(v=>v.id===\"aerial\")); 1"},{"wait":7000},{"shot":"/tmp/cuby-shots/x.png"}]'
#   software GL is slow (1-10 fps): allow long settles; a view jump needs ~7 s before its screenshot.
NODE_USE_ENV_PROXY=1 node ../tools/gemini-qa.mjs /tmp/cuby-shots/$TASK-hero.png "what to check"   # art-director critique by Gemini
```
Open your screenshots with your image viewer and judge them critically (does it look like a real photo of a home in
Pacific Palisades?). Iterate until it looks right, not just until it compiles.

## Report (final message)
What you integrated (repo, licence, what part), files changed, before/after numbers (fps/calls/triangles), tests run
and results, golden files regenerated, known issues, and paths of your best screenshots.

## Artifact size budget
The published artifact can hold at most 512 files per version (currently ~500 used). Do not add new files unless
necessary: pack textures into atlases, reuse existing assets, delete assets you make obsolete (and grep that nothing
references them). Prefer one combined file over many small ones.

## Variant A reference (read-only)
Another team's version of this product is checked out at /home/user/luminousink/5686g/studio (branch cuby-studio-variant-a;
README.md and HANDOFF.md explain it). The owner prefers its lighting (Blender Cycles-baked lightmaps: tools/bake.mjs,
tools/bake/bake.py, src/engine/bake/, src/engine/env/), its furniture (CC BY 4.0 Objaverse/Sketchfab models:
tools/fetch_objaverse.py, tools/objaverse.json, src/engine/interior/, in-app credits) and its landing page
(src/ui/Landing.tsx, src/ui/site/). Port ideas, code and assets from it where your task says so (keep licences and
attribution: CC BY models need visible credits). Never modify that checkout.

6. Never deploy, upload or publish anything (no Netlify, no GitHub, no artifact publishing); the owner has limited hosting credits and decides when anything goes live. Work stays in the worktree.
