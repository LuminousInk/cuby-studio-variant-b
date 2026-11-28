TASK=varA-lighting. Read tools/agents/COMMON.md first and follow it.
Goal: lighting at least as good as Variant A's. Study /home/user/luminousink/5686g/studio: Blender Cycles lightmap bakes
(tools/bake.mjs, tools/bake/bake.py, src/engine/bake/ — signatures, uv1 charts, RGBE WebP atlases), src/engine/env/
(sun, night lights, room probes, coastal atmosphere), src/engine/render/ (exposure metering, refinement). Replace our
three-gpu-pathtracer bakes with Cycles bakes: install Blender's Python module (pip install bpy — or a Blender binary from
download.blender.org) in a venv under /tmp or the worktree; run headless bakes for every home (golden-hour + day presets,
128/64 spp, OIDN denoise if available), ship atlases as WebP (respect the file cap: one atlas per level/preset), with
signature fallback to live lighting when geometry/furniture changed. Port their exposure/night-light improvements where
better than ours. Verify interiors and exteriors at 12/17.5/21 h, before/after side by side, gemini-qa "photoreal light?".
