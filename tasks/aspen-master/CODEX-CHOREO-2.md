# Codex task: fix the choreography so it passes G3, and apply style A (pass 2 of Phase 3)

Read first, in full: `docs/aspen-master/COWORK-MASTER-PROMPT.md` (sections 3, 5 and 6; decisions D1 to D5 are owner-confirmed), `tools/aspen-master/blender/choreo.py`, `tools/aspen-master/blender/still.py`, `docs/aspen-master/CHOREO.md` (the previous run's notes), and `tasks/aspen-master/CODEX-CHOREO-1.md`.

Where pass 1 stands (checked by the reviewer, 2026-12-03): the G3 table in `CHOREO.md` shows 0 failures in 1,245,231 visibility samples, and the no-float checks pass at 3, 7, 11, 15, 18 and 23 s. The reviewer's contact sheet of the nine smoke frames (`D:/renders/aspen-master/review/choreo-1-sheet.png`, left to right, top to bottom: 0.8, 3.0, 7.0 / 11.5, 15.0, 18.0 / 22.0, 25.9, 26.0) shows these problems to fix:
- 7, 11.5 and 18 s: a large dark tree sits in the foreground and blocks part of the frame.
- 22 s: a dark shrub sits in the foreground at the bottom centre.
- 25.9 and 26.0 s: the finished house uses the app's graphite panels and cedar, not style A.

Keep everything that passes now.

Fixes:

1. **Vegetation on the camera path (fails the film rule "never on the camera path").** Remove every vegetation or landscape object (trees, shrubs, specimen plants and their clumps) whose footprint lies within 9 m of the camera's orbit circle in the horizontal plane. The circle has radius 38 m about the orbit centre in app coordinates (x = 0.1, z = 3.6); convert to Blender as (x, -z). Use `cam_path.json` to confirm the circle. Print how many objects you removed. Keep everything outside that band, including the terrain, the sea and the house.

2. **Glass at 23 s.** The earlier run had four wall glass delivery pieces that floated (`main/walls:glass delivery.062`, `.065`, `.068`, `.071`). The latest choreo-1 run reports them as attached (1,482 of 1,482 contacts at 23 s). Re-run the check to confirm that. Change those pieces only if the check fails.

3. **Style A, decision D5.** The finished exterior currently uses the app's graphite panel and cedar finish. Decision D5 (owner-confirmed) makes style A, Modern Farmhouse, the default look. Style A's exterior, from `docs/model-home/aspen/STYLE-DIRECTION-V2.md`, is crisp white vertical board-and-batten on the panel walls, black steel window and door frames, dark standing-seam roof edges, natural light-oak or cedar soffits and entry-door accents, and dark charcoal garage doors (solid panels). Apply this to the finished materials from the 16.25 s cladding stage onward, and keep the insulated wrap grey before it. Use the CC0 materials already on disk where they fit (`D:/renders/aspen-master/assets/pbr/`). Note any conflict you find in `tools/aspen-master/CONFLICTS.md`.

4. **Re-run G3 in full** and record the numbers: the no-pop check over all visibility samples (include the new parts from fix 5), and the no-float check at 3, 7, 11, 15, 18 and 23 s.

5. **Survey stakes and string lines at 26 s.** Choreo-1's report says visible survey flags remain in the finished shot. The reviewer's look at the 26.0 s frame at 1280x720 did not show any, so check at full resolution. If any stake or string is still visible at 26 s, give it a visible carry-out path into the yard stacks between 16.25 and 20 s, with no fade and no pop, and add it to the no-pop check. The finished house plus the site equipment is the only thing the film should end on.

Then render the eight smoke frames at 1280x720, 32 samples, to `D:/renders/aspen-master/choreo-smoke2/` at t = 0.8, 3.0, 7.0, 11.5, 15.0, 18.0, 22.0 and 25.9, plus t = 26.0. View every one with your image tool and say what you see in each. Fix anything that is still wrong before you finish.

Rules:
- Do not commit or push. Leave the changes in the working tree; the reviewer reads your report, then commits.
- Do not edit `camera.mjs`, `cam_path.json`, or anything under `live/`.
- Read and write only inside this repository folder and under `D:/renders/aspen-master/`.
- No Higgsfield, no credits, no network downloads except the CC0 files already on disk.
- Keep the sea and foliage from pass 1 in place; do not change the sea shader in this pass.
- Run one headless Blender process at a time. Render on CPU (the default): the one-frame test showed the oneAPI GPU was not faster.
- Add one row to `tools/aspen-master/CONFLICTS.md` for the external repo `github.com/LuminousInk/aspen-model-home` (commit c007c8f). Its `MASTER-PROMPT.md` is the older brief (one 8 degree monoslope roof, no solar, 18.3 m front yard, Coastal Modern default), superseded by D1 to D5. Its two GLBs are byte-identical to ours (`aspen-with-site.glb` sha256 283e490e..., `aspen-house-furnished.glb` sha256 619e28f0...), so no geometry comes from that repo.

Final message: the fixes with their numbers (vegetation objects removed; G3 no-pop and no-float results; the glass pieces checked or moved; the finish change; the survey-stake result), the smoke frames you viewed and what you saw in each, and what is still wrong. Be exact about what passed and what did not.
