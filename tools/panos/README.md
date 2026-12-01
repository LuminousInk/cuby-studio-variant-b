# 360° photo tour

The pano baker loads the app's default design package and finishes in Chromium, waits for furniture and textures, and uses the same offline GLB exporter as the stills. It resolves cameras from the current HomeSpec and settled scene every time it runs.

## Overnight bake

After the furniture and design packages have merged, use the installed Blender 5.3 Python environment with Pillow and NumPy. Start the following from the repo root.

```sh
CYCLES_PYTHON=/path/to/render-venv/bin/python nohup tools/panos/run-batch.sh </dev/null >/tmp/cuby-panos-launch.log 2>&1 &
tail -f /tmp/cuby-shots/panorama-pipeline-1/batch.log
```

The runner builds Vite and exports the latest home scenes on each invocation. It holds `/home/user/wt/night/cpu-heavy.lock` while working, runs at niceness 10 and pins the renderer to at most three available logical CPUs. The five-hour timeout starts after lock acquisition. Logs, exports, WebPs and completion receipts live under `/tmp/cuby-shots/panorama-pipeline-1`. Keep that directory for a resume, or set `CUBY_PANOS_WORK` to another scratch path.

`--proof` renders the first station of every home and writes 100% opening, seam and pole crops beside each WebP. `--export-only` exercises placement and export without running Cycles. The normal batch writes into `live/public/assets/panos/<home>/` and atomically updates its catalogs as images finish. A station is reusable when its GLB, scene metadata, pose, render inputs and output checksum match. A furniture or design change invalidates the affected home even if the previous bake finished.

Build Vite again after rendering to include the verified catalog. A home with a partial catalog keeps its existing legacy stations where they have no replacement. The build omits the superseded panorama files. A public build excludes the LA directory and its catalog.

## Stations and exposure

The first station of each home is its great room. Use `view` for an authored walk composition, `room` for a specific room or `platform` for a terrace or deck. For new rooms, the placement starts from the room centre and looks for supported floor clear of walls and furniture at 1.55 m. Inspect an export when changing a station. Each metadata file keeps the actual camera pose used by Blender and the live 3D handoff.

There are 33 planned stations. Woodland, Aspen and Desert 1118 have six each. Desert 694 has one bedroom. LA Rebuild presents the open living, kitchen and dining floor plate as one station. Modern Farmhouse uses five stations covering the main living spaces, primary rooms and porch.

The frame uses the stills' Nishita atmosphere, procedural cloud sheets, portal and practical rig, and material translation. AgX exposure balances the interior against the windows. Highlight bloom wraps across the equirectangular seam. Cycles uses adaptive sampling up to 24 samples and OIDN albedo and normal guides. Every WebP is decoded and checked for seam discontinuity and zenith and nadir variation. The proof crops also support visual checks of glass, surfaces, noise and camera clearance.

## Budget

Each 4096×2048 WebP is capped at 540,000 bytes. With 33 stations the image ceiling is 17.82 MB. The encoder starts at quality 82 and steps down per image. The catalog contains the small inlined WebP previews, so each station adds only one image file.

Allow roughly 3–4.7 hours for a cold batch of 33 stations. That planning estimate assumes 5–8 minutes per station plus build and export, with Cycles sampling capped at 420 seconds per station. Import, denoise and encode add time. Use the receipt's `seconds` column and the batch log to revise the estimate after the proofs. Cache hits reduce the number of renders. The runner's five-hour cap preserves completed files and receipts for a resume if the machine runs slower.
