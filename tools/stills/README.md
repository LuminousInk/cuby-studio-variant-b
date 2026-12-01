# Cuby Studio stills

The still pipeline exports the configurator's settled home, finishes and SiteSpec to glTF. Blender Cycles dresses and lights that scene. The driver publishes responsive WebPs and captions under `site/demo/public/studio/img/` and builds the two-frame 1440 × 1620 configurator landing strips. The existing demo build points the page hero and gallery at the generated manifest.

## Setup

Use the existing app and asset-pipeline Node dependencies, Playwright Chromium and Blender 5.3's Python module in an external environment.

```sh
python3.13 -m venv /tmp/cuby-render-venv
/tmp/cuby-render-venv/bin/pip install 'bpy==5.3.0' Pillow numpy
export CYCLES_PYTHON=/tmp/cuby-render-venv/bin/python
export CUBY_STILLS_WORK=/tmp/cuby-stills
```

The driver builds Vite on the first cache miss. Set `CUBY_STILLS_DIST` to reuse a production build. If headless WebGL stalls during scene export, set `CUBY_CAPTURE_HEADED=1` and run the driver under `xvfb-run -a`. The default work directory is `tools/stills/.work/`. It contains cached glTF exports, decoded scans, metrics, previews and completion receipts. Keep these outside the published directories.

## Render

```sh
node tools/stills/render.mjs woodland-modern hero --preview --threads 3 --spp 4
node tools/stills/render.mjs --all --resume --threads 3 --spp 8 --width 1280 --time-limit 27
node tools/stills/render.mjs woodland-modern hero --force --threads 3 --spp 24
```

The batch orders heroes first, followed by matched cladding, matched dusk, daylight approaches and remaining gallery views. Re-run the same arguments to resume a batch. A completion receipt records the shot, renderer revision and sampling settings. The driver checks the derivative headers and size before skipping it. Use `--publish-only` after editing captions to refresh the manifest from existing derivatives. `--force` replaces the selected frames. `--export-only` warms the scene cache. After changing the app geometry or export code, point the driver at a fresh build and work directory. After a hard container stop, move a stale `render.lock` directory aside if the owner has exited.

The default source is 2400 × 1350 at 10 spp. `--preview` uses a 768 × 432 source and writes under the work directory. `--time-limit` caps the Cycles sampling phase. Scene setup, clear-sky control, denoising, compositing and encoding add time. The driver runs child processes at niceness 10, limits Cycles and OIDN to three threads or fewer, and sets Linux CPU affinity. The JSON files in `metrics/<home>/` record setup and render/encode time per shot and the exterior sky audit.

The delivery uses 1280 px masters. The encoder derives 2400, 1200 and 720 px WebPs. It lowers 2400 px quality as needed to stay within 380,000 bytes per image and validates the catalog against a 22,000,000 byte budget. Each landing strip uses the hero and authored alternate. The manifest uses paths relative to `img/`.

## Landing portraits

The compositions in [landing-shots.json](landing-shots.json) use a vertical 36 mm sensor fit. Each shot reserves sky above the roofline and ground below the house for the landing controls. The render uses the golden-hour Nishita setup, cloud sheets, site dressing, and CPU Open Image Denoise.

```sh
flock -w 600 /home/user/wt/night/cpu-heavy.lock \
  node tools/stills/render.mjs woodland-modern --portrait --preview --spp 3 --threads 3
flock -w 600 /home/user/wt/night/cpu-heavy.lock \
  node tools/stills/render.mjs --portrait --spp 6 --threads 3
```

Omit the home ID to render all six with a private production build as the export source. Review the 1080 × 1920 WebPs in `$CUBY_STILLS_WORK/portraits/` and copy approved images into `live/public/assets/landing/`. The encoder uses quality 78–82. For a frame that exceeds 170,000 bytes at quality 78, it retries with gentle softening in the outer sky and foreground. The driver records timing and WebP settings beside the other render metrics. The existing public build filter excludes the private home's portrait.

## Author a shot

- Under the home in [shots.json](shots.json), set a unique lowercase ID, scene kind, space, light, finish label and image description. A `gallery: false` shot is reserved for another page component.
- For interiors, `camera.view` names a saved app view. `interior` can select an app palette. The still camera uses a horizontal lens axis and shifts the sensor to frame the room.
- Exterior `camera.position` and `camera.target` use Three.js coordinates in metres. `camera.eye` places the camera above the terrain. `camera.lens` is the horizontal 35 mm equivalent. `camera.shift`, `camera.focus` and `camera.fStop` control framing and focus.
- `light` accepts `golden`, `day` or `dusk`. `sunAzimuth`, `sunElevation` and `ev` tune the preset. The optional `skyTuning` controls cloud threshold, visible sky exposure, halo radius and cool fill for individual compositions. `clampDirect` and `clampIndirect` can reduce isolated highlight noise in a difficult interior. Use an identical camera for comparisons and list both IDs in `pairs`. `exterior` takes the configurator's finish references. `ground: "desert"` selects the dry ground and planting palette.
- The authored lot paths, terrace geometry and ocean stay part of the export. `site_dressing.py` adds terrain-conforming approach paths, graded planting shoulders, ornamental drifts with falloff, and offshore or inland horizon layers. Placement is seeded and shared across camera and finish changes.

## Look and sky measurements

The frame uses a Nishita scattering sky with a directional color grade, a separate solar key, a bounded noise-shaped Cycles cloud volume and exponential height haze. The four distant ridge layers get progressive aerial tint in addition to the height haze. AgX, highlight bloom, lens depth of field, mild grain and vignetting finish the frame. The same sky, ground and solar lighting appear through the thin glazing in interiors.

The sky audit uses the depth pass to exclude surfaces and restricts samples to sky above the level camera's horizon. The reported measurements are mean HSV saturation, mean blue minus the larger of red and green, mean upper-sky luminance minus mean near-horizon luminance, and luminance standard deviation. Cloud coverage is a screen-space estimate based on the pixel color difference from a camera-matched cloud-free render. Haze, glare and leaf edges can affect the estimate. [Blender sky texture manual](https://docs.blender.org/manual/en/5.0/render/shader_nodes/textures/sky.html)

The dressing adapts the owner-provided Variant A workflows for path ribbons, clearance-aware planting, folded hills and aerial perspective. Decoded planting and tabletop details reuse the catalog's CC0 scans. [Asset credits](../../assets-pipeline/CREDITS.md)

## Walkthrough videos

```sh
node tools/stills/video.mjs woodland-modern
node tools/stills/video.mjs aspen --seconds 8 --fps 6 --width 640 --interpolate
```

Use the same Blender venv and Chromium setup as the stills, plus Linux `taskset`, `nice` and FFmpeg with libx264, libvpx-vp9 and libwebp. Set `CUBY_FFMPEG` to use an external FFmpeg binary. The default source is eight seconds at 960 px and 12 fps, with three Cycles samples and CPU OIDN. The export samples the settled app's tour, with short edits of longer moves. The video sky uses two shaded noise sheets so nearby surfaces and the camera can move without the cost of the stills' cloud volume.

The renderer caps render and encode work at three logical CPUs with niceness 10 and a conservative aggregate budget of 90 CPU minutes per render configuration. The scratch `video/<home>/<configuration>/timing.json` records stage times and core limits. Re-run the same command to reuse validated PNGs. The render inputs, scene and Blender build are fingerprinted. Changed inputs get a new frame cache. Use a fresh build/work directory after changing the app or the exported asset inputs.

`--interpolate` uses FFmpeg motion compensation within each tour shot. `--blend` uses lighter frame blending with scene-change detection. Both formats deliver 24 fps without audio. The driver checks each clip against the 6 MB ceiling, writes the WebP poster, and updates the published still catalog with the media paths. Desktop playback loads only while the hero is visible and eligible. The static hero image remains available through the still catalog.
