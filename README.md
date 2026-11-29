# Cuby Studio — Variant B

A real-time, photoreal WebGL home configurator and editor for Cuby homes (Pacific Palisades collection):
walk through each plan on a phone, change finishes and time of day, edit walls, openings and furniture,
and render a path-traced still.

- `live/` — the app: Vite + React 19 + TypeScript (strict) + three.js r187, postprocessing, n8ao,
  three-mesh-bvh and three-gpu-pathtracer (photo mode). Homes are data (`live/src/model/homes/*.ts`) built
  procedurally (`live/src/builder`), furnished from `live/src/furniture`, landscaped by `live/src/landscape`.
- `assets-pipeline/` — fetches and optimises CC0 assets (Poly Haven, ambientCG) into the packed formats the
  app loads; sources and licences are in `assets-pipeline/CREDITS.md`.
- `tools/` — headed browser checks (`view.cjs`), layout tools, and the cheap-model worker runners
  (`wk.mjs` for OpenCode Go API tasks, `oc/run.sh` for agentic OpenCode CLI tasks).

## Run

```bash
cd live && npm install && npm run dev
```

`npm test` runs the unit, golden-geometry and layout-lint suites; `npx vite build` produces the static bundle.

## Open-source building blocks

three.js, postprocessing, n8ao, three-mesh-bvh, three-gpu-pathtracer, fflate, meshoptimizer, glTF-Transform;
wall-snapping after blueprint3d; still-frame accumulation after three.js TAARenderPass and threepipe's
ProgressivePlugin; furniture placement constraints after allenai/Holodeck. CC0 models and textures from
Poly Haven and ambientCG.

## Rebuild the daylight atlases

Install Blender's Python module in an offline bake environment and run the bake driver from the repo root. It uses the installed Playwright Chromium and xatlas to export the scene and pack charts.

```bash
python3.13 -m venv /tmp/cuby-cycles
/tmp/cuby-cycles/bin/python -m pip install bpy==5.3.0 pillow opencv-python-headless
BAKE_PYTHON=/tmp/cuby-cycles/bin/python node tools/bake-lightmaps.cjs
```

Pass home IDs to limit the run. Use `--export-only` to write inputs under `/tmp/cuby-lightmaps`, `--from-cache` with home IDs to bake those inputs, and `--publish-cache` to repack and publish completed cached atlases. `--cache`, `--density`, `--threads`, `--samples-golden` and `--samples-day` override the defaults.

The Cycles workflow follows Cuby Studio Variant A. It traces skylight and sun bounce, with movable furniture casting baked occlusion on static receivers. The default budgets are 128 samples for golden hour and 64 for daytime, with Open Image Denoise when available. Each level and preset gets one lossless RGBE WebP. In daylight the bake replaces live diffuse fill on mapped surfaces and preserves live direct sun, practicals and reflections. LA Rebuild blends its shell bake with live fill so its interior styles can change independently. A mismatched geometry or furniture signature falls back to live lighting. [Blender licence](https://www.blender.org/about/license/), [Cycles licence](https://github.com/blender/cycles/blob/main/LICENSE), [Open Image Denoise licence](https://github.com/RenderKit/oidn/blob/master/LICENSE.txt), [xatlas licence](https://github.com/jpcy/xatlas/blob/master/LICENSE).
