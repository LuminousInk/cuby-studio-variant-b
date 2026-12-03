# Codex task: Blender construction choreography (Phase 3 of docs/aspen-master/COWORK-MASTER-PROMPT.md)

Read first, in full:
1. `docs/aspen-master/COWORK-MASTER-PROMPT.md` sections 3, 5 and 6. The film rules, decisions D1 to D5 (owner-confirmed) and gates G1 to G5 apply.
2. `tools/agents/aspen-master-choreo-1.md` (the seconds table and the part rules). Where it asks for solar at 13 to 16.25 s, D3 wins: solar goes on every roof at 23 to 26 s, after glazing.
3. `tools/aspen-master/blender/still.py`, `foliage.py`, `site_detail.py` (the current still renderer with flags `--ocean --foliage --pbr`), and `docs/aspen-master/SEA.md`.

Inputs (read only): GLB `C:/Users/diazd/OneDrive/Desktop/Cuby Studio Workspace/cuby-studio-variant-b/docs/model-home/aspen/export/aspen-with-site.glb` (metres, +Y up; the Blender importer makes it Z-up with x, -z, y). Camera path `D:/renders/aspen-master/cam_path.json`. Blender 5.3 is at `C:/Program Files/Blender Foundation/Blender 5.3/blender.exe`.

Goal: add a `--choreo` flag to `still.py` that animates the 26 s build for a given time `t` in seconds, implemented in a new file `tools/aspen-master/blender/choreo.py`. The camera must not change: use `cam_path.json` frame `round(t * 30)` exactly. Without `--choreo` the still renders as before.

Stages (seconds): 0 to 1.6 cleared lot (survey stakes, string lines, site equipment in place). 1.6 to 4.6 helical piles rotate and screw down at the grid points, caps follow. 4.6 to 9.75 galvanized steel frame: floor beams and joists, wall tracks, C-studs, headers, rafters, each carried in and fixed. 9.75 to 13 rough-ins: ducts, pipes and conduit slide into the frame bays. 13 to 16.25 insulated grey wrap panels slide from pallet stacks into wall and roof positions, then roof sheets. 16.25 to 20 cladding, trim and deck boards (the first wood appears here). 20 to 23 glazing, the wide sliders, the garage doors and the entry door travel in and lock. 23 to 26 solar panels lay down on every roof (D3). At t = 26 the model must equal the finished house exactly.

Part rules: derive the parts procedurally from the GLB geometry (for example split each wall and roof into stud or panel members on a fixed grid), with a fixed seed (42173). For each part store its start, its end, t_start and t_end. Position = lerp(start, end, smoothstep(clamp((t - t_start) / (t_end - t_start)))). Each part must be visible from its first frame, sitting on a pallet, in a stack or at the container door, and must travel a visible path. Nothing fades, scales up from zero or pops. Parts may ease; the camera may not. At most about 4 s per part. Galvanized steel only until the 16.25 s stage. No cranes, excavators, loaders or trucks; parts carry themselves. Site equipment (container fabrication unit, yellow-pole masts, pallet stacks with safety tape, ground mats, scaffold railings) stays in the front-yard area behind the house as seen from the start camera. Keep the sea and foliage from pass 1 in place.

Gates to report:
- G3 no-pop check: every part's visibility changes only at its start time, verified by a script over t = 0 to 26 in 0.1 s steps.
- G3 no-float check: attached members' bounding boxes overlap at t = 3, 7, 11, 15, 18 and 23 (print the counts and any failures).
- Smoke renders at 1280x720, 32 samples, at t = 0.8, 3.0, 7.0, 11.5, 15.0, 18.0, 22.0 and 25.9, written to `D:/renders/aspen-master/choreo-smoke/`. Look at every one yourself and fix anything that floats, intersects, pops or shows wood before the frame stage.

Deliverables: `tools/aspen-master/blender/choreo.py`; the `--choreo` flag in `still.py`; `docs/aspen-master/CHOREO.md` with the stage table as implemented, part counts per stage, per-frame render times, the G3 numbers, deviations and why; and any new conflicts added to `tools/aspen-master/CONFLICTS.md`.

Rules: do not commit or push; leave the changes in the working tree and list them in your final message. Do not edit `camera.mjs`, `cam_path.json` or anything under `live/`. Read and write only inside this repository folder and under `D:/renders/aspen-master/`. No Higgsfield, no credits, no network downloads. Heavy renders stay on D:. Final message: what was built, the G3 numbers, the smoke frames you viewed and what you saw in each, and what is still wrong.
