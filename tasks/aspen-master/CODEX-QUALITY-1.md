# Codex task: Aspen Blender quality, pass 1 (write only under tools/aspen-master/blender/, docs/aspen-master/, tools/aspen-master/CONFLICTS.md)

Context: read docs/aspen-master/QUALITY-PLAN.md and tools/aspen-master/blender/still.py. The Blender still renders the exported Aspen GLB (`C:/Users/diazd/OneDrive/Desktop/Cuby Studio Workspace/cuby-studio-variant-b/docs/model-home/aspen/export/aspen-with-site.glb`, metres, +Y up) with a CC0 HDRI at `D:/renders/aspen-master/assets/`. Blender: `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe` (run with `-b --factory-startup --python ...`). Camera poses: `D:/renders/aspen-master/cam_path.json`. Do not edit anything under live/. Do not touch camera.mjs or cam_path.json. No network except downloads of CC0 assets from polyhaven.com and ambientcg.com.

## A. Sea (highest priority)
The GLB has no ocean. The app builds the coast in code: live/src/landscape/ocean.ts (Ocean class, shoreBase, seaOrigin), live/src/landscape/coastalSite.ts (makeCoast, coastalHeight, oceanLevel), and terrain.ts (sea level). Read these (read-only). Determine the sea level and the coastline position in app coordinates (x, y up, z), and the coast angle. Then add to still.py a correct sea: a Blender ocean surface at that level, covering only the area beyond the shoreline on the +Z side (app), with a Principled shader (deep teal, roughness 0.05, Fresnel), and a subtle wave normal map if available. Verify by rendering frames 0, 390 and 779 at 1280x720 with 32 samples and viewing each. The sea must be visible on the +Z side at frame 0 and must not show through the lot. Record the numbers you used in docs/aspen-master/SEA.md.

## B. Foliage
The clumps render as dark smudges. In still.py, replace the instanced smudges with placed CC0 foliage or a Blender particle/geometry-nodes scatter of mixed species, keeping the app's placement positions (they come from the GLB). Compare before and after in two crops. Document in docs/aspen-master/FOLIAGE.md.

## C. Materials
Download 3 CC0 PBR sets from ambientcg.com (e.g. a dry scrub ground, a grey concrete, a dark-stained wood) into D:/renders/aspen-master/assets/pbr/. Use them on the terrain, the walk paths and the deck. Record licences in docs/aspen-master/CREDITS.md (CC0, author, URL).

## Rules
- Each render: `--samples 32` at 1280x720 for review; the final check at 1920x1080 is one frame only.
- Look at every image you produce and iterate until it is right; say so in the report.
- Do not commit. Leave the files in the working tree and list them in your final report.
- Final message: what changed, the exact commands, per-frame times, what still looks wrong.
