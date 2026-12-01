# Cuby Studio stills

Render the five public homes from the configurator's geometry, staging and finishes. The browser exports the settled app to binary glTF. Blender Cycles renders the frame with CPU Open Image Denoise. The asset pipeline publishes the WebPs and captions under `site/demo/public/studio/img/` and assembles the configurator's 1440 × 1620 landing strips from the hero and alternate exterior.

## Setup

Use the app's existing Node dependencies, Playwright with Chromium, and Blender 5.3's Python module in an external virtual environment.

```sh
python3.13 -m venv /tmp/cuby-render-venv
/tmp/cuby-render-venv/bin/pip install 'bpy==5.3.0' Pillow numpy
export CYCLES_PYTHON=/tmp/cuby-render-venv/bin/python
```

The driver builds the app on the first cache miss. Set `CUBY_STILLS_DIST` to use an existing production build. Set `CUBY_STILLS_WORK` to move the cache and the preview files, which default to `tools/stills/.work/`. Keep the Blender environment and raw files outside the published directories.

Shots with `sky: "evening"` use `curl` on the first render to cache the checksummed 1K Evening Road 01 HDRI. Subsequent renders use the local copy under the work directory. [Poly Haven Evening Road 01 Pure Sky](https://polyhaven.com/a/evening_road_01_puresky)

## Render

```sh
node tools/stills/render.mjs woodland-modern hero --preview --threads 3 --spp 4
node tools/stills/render.mjs woodland-modern hero --threads 3 --spp 12
node tools/stills/render.mjs modern-farmhouse --all --resume
node tools/stills/render.mjs --all --resume --threads 3 --spp 8
node tools/stills/render.mjs woodland-modern hero --force --threads 3 --spp 32
```

Batch order is heroes, matched cladding, matched dusk, afternoon, then interiors. Completed derivative sets are skipped by default. A failed shot is reported and the queue moves on. `--force` regenerates the selected frames. `--export-only` warms the scene cache. After changing app geometry or export code, remove the cached build and the scene exports under the work directory, or point the driver at a fresh build and work directory.

The default source is 2400 × 1350 at 10 spp. `--preview` uses a 768 × 432 source and writes to the work directory. Use `--width 1280 --time-limit 36 --spp 8` for a time-boxed first pass. The sampling limit caps the Cycles sampling phase, with scene setup, denoising, compositing and WebP encoding taking additional time. That first pass upscales the 2400 px derivative. A later native-width run can replace it. The per-frame log reports export, scene setup and render/encode times in seconds.

The delivery used 1280 × 720 sources with 1600 × 900 sources for the Canyon Modern and Aspen golden-hour comparisons. At three threads and an 8-spp cap, the delivered frames took 28–83 seconds at 1280 px and 46–89 seconds at 1600 px, excluding browser export. Exporting a finish configuration took about 13–40 seconds once its scene was ready.

All render subprocesses run at niceness 10. Cycles and OIDN use up to three threads. The driver also restricts CPU affinity on Linux so ancillary renderer threads share the same allocated cores.

The encoder targets WebP qualities 80, 82 and 84 at 2400, 1200 and 720 px. It lowers the quality of the 2400 px file when needed to stay within 380,000 bytes. The complete gallery has a 22,000,000 byte budget. The manifest lists only complete images and pairs, with paths relative to `img/`. A landing strip uses the authored alternate once available and can use dusk while the afternoon shot is still queued.

## Author a shot

Add an entry to the home's `shots` array in [shots.json](shots.json). Choose a unique lowercase ID, the scene kind, space, light preset, finish label and alt text.

- For interiors, `camera.view` names a saved app view. `interior` optionally selects an app palette ID such as `light-oak` or `walnut`.
- For exteriors, `camera.position` and `camera.target` are Three.js coordinates in metres with Y up. `camera.eye` places the camera that far above the sampled terrain at its X/Z position. `camera.lens` is the horizontal full-frame equivalent in millimetres. Use `camera.shift` to reframe vertically while keeping the camera level.
- `light` accepts `golden`, `day` or `dusk`. Set `sky: "evening"` on a golden-hour shot to use the clouded HDRI and warm practical fill. `sunAzimuth` and `ev` can tune a composition. `camera.focus` and `camera.fStop` control depth of field.
- `exterior` accepts the configurator's primary, secondary or per-wall finish references. Set up a comparison by using the same camera in both shots and adding their IDs to `pairs`. Exteriors can opt into the dry-climate ground blend with `ground: "desert"`.
- The Canyon Modern `day-match` frame supplies the website's afternoon stop between the matched golden and dusk frames. `gallery: false` reserves that frame for the demo.

## Look development

The scene transport and CPU Cycles setup extend the presentation exporter and panorama renderer already in this repository. The thin-glass and foliage shaders, separate visible-sky exposure, daylight portals and depth-based haze adapt Variant A's owner-provided gallery workflow. The renderer retains authored UVs and the app's finish choices. Sweeping solar angles and practical lights come from the chosen time preset and the configured home. The still post-processing applies AgX, preset white balance, highlight bloom, fine grain and a vignette.

The packed day and dusk skies are Poly Haven's Qwantani Afternoon and Qwantani Dusk 2 pure skies. Bundled scanned textures and vegetation retain the sources in [asset credits](../../assets-pipeline/CREDITS.md). [Poly Haven CC0 license](https://polyhaven.com/license)
