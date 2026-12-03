# Aspen master render: handoff

Snapshot taken 2026-12-03 07:12 UTC from the overnight run. Source of truth for everything below is this branch, not the container. Scene code is WIP and was still being edited when this was written.

## Goal

A clean 3D master of the generic Aspen home on a Palisades-style coastal bluff, with an ocean view:

- **Build film:** 26.0 s, 30 fps (780 frames), one continuous camera orbit while the house is assembled. Target 2560x1440. Fallback 1920x1080 if a frame takes more than about 12 s. 4K is out of scope for a single overnight pass.
- **Interior flythrough (stretch):** 14.0 s, 30 fps (420 frames), from the deck at the great-room sliders into the room, ending on the kitchen island.
- **Deliverables:** frame JPEGs, `cam_path.json`, `manifest.json` with QA gates, `aspen-build-master.mp4` (under 32 MiB for the site).

Later steps (Higgsfield restyle, site build) are not part of this handoff and need the owner's approval before any credits are spent.

## What's on this branch

| Path | What it is |
| --- | --- |
| `tools/agents/aspen-master-scene-1.md` | Brief: scene, camera, renderer, smoke tests |
| `tools/agents/aspen-master-choreo-1.md` | Brief: 26 s construction choreography |
| `tools/agents/aspen-master-fly-1.md` | Brief: 14 s interior flythrough (stretch) |
| `tools/agents/aspen-master-qa-1.md` | Brief: QA gates, contact sheet, MP4 and manifest |
| `tools/agents/COMMON.md` | General rules the briefs assume |
| `tools/aspen-master/*.mjs`, `README.md`, `CONFLICTS.md` | WIP scene harness snapshot: `scene.mjs`, `camera.mjs`, `cam_path.mjs`, `render.mjs`, `browser.mjs`, `site.mjs`, `paths.mjs` |

Not on this branch: `choreo.mjs`, `fly-camera.mjs`, `assemble.sh`, `TIMING.md`, `CHOREO.md`, `FLY.md`, `QA.md`, and any renders.

## Status at snapshot

- `aspen-master-scene-1`: in progress. Scene, camera and renderer code exist. README and CONFLICTS are written. No smoke frames or timings exist yet. The task was resumed once after a container restart.
- `aspen-master-choreo-1`, `aspen-master-fly-1`, `aspen-master-qa-1`: queued behind scene-1. Not started.
- Nothing from this chain has been merged to `main`.

## Spec (from the briefs)

**House.** Generic Aspen from `live/src/model/homes/aspen.ts` on `main`. House centre about (0.1, 0, 3.6). Street centreline z = -25 m. Garage doors face -Z. Deck, great-room sliders and ocean face +Z. Driveway corridor x = 3.5 to 14 m. Build geometry from the spec. There is no Aspen .glb in the repo.

**Terrain.** Public USGS 3DEP-derived Palisades DEM at `live/public/assets/terrain/palisades-dem.{json,bin}` and `palisades-surface.bin`. Dry coastal scrub, tan and sage. Ocean plane on +Z, visible from the start camera.

**Forbidden inputs.** `live/private-assets`, `docs-private`, `la-rebuild-parcel.bin`, anything named `laRebuild*` or `privateParcel*`. The render must be generic. The renderer already rejects these imports.

**Camera (`camera.mjs`).** Centre (0.1, 0, 3.6), radius 38 m, height 7.6 m, look-at (0.1, 2.0, 3.6), vertical FOV 45.7°. Start at 180° (ocean side). θ(t) = 180° + 360° × t/26, linear, no easing. Angular speed 13.846°/s. The camera never stops and is not edited by the choreography.

**Lighting.** Golden hour, sun elevation 8 to 12°, warm key, cool sky fill, ACES tone mapping, sRGB. Fixed for the whole clip. No fog, haze, bloom, DOF, motion blur or grain.

**Build choreography (seconds).**

| Time | Stage |
| --- | --- |
| 0 to 1.6 | Cleared lot, stake outline, site equipment |
| 1.6 to 4.6 | Helical piles screwed down, pile caps |
| 4.6 to 9.75 | Steel frame: joists, wall tracks, C-studs, headers, rafters |
| 9.75 to 13 | Rough-ins: ducts, pipes, conduit |
| 13 to 16.25 | Insulated panels, roofing sheets |
| 16.25 to 20 | Cladding, trims, deck boards (first wood-look finish) |
| 20 to 26 | Glass, sliders, garage doors, entry door; equals the finished scene at t = 26 |

Rules: every part is visible from its staging position and travels a visible path. Nothing fades, scales from zero or pops. Structure is galvanized steel only. No wood or plywood until the Style stage. No solar panels. No cranes, excavators, loaders or trucks. Parts may ease. The camera may not.

**Flythrough.** Start outside on the deck at the sliders, camera about 1.6 m high, looking into the room. Constant forward speed through the slider. Constant pan of about 25° right. Keep moving to the last frame, which frames the kitchen island. No people, no floor plan drawn.

**QA gates.** (1) Camera constant-speed check. (2) Consecutive-frame difference: flag spikes above 3× the median. (3) Static background (terrain, ocean, sky) must not drift beyond camera motion. (4) Contact sheet every 39 frames, checked by eye for lumber, machinery, floating or intersecting parts, popping. (5) Loop closure: last frame versus frame 0 at the same pose.

## Owner decisions still open

1. **Roof.** The master direction says one 8° monoslope roof. `aspen.ts` says 12 flat roof sections at several heights plus one shed roof over the ADU. The scene follows `aspen.ts` and logs the difference in `CONFLICTS.md`. Needs a ruling.
2. **Street setback.** The brief asks for about 18.3 m (60 ft) from street edge to garage doors. `aspen.ts` puts the garage face at z = -9.89 m, about 12.1 m from the near street edge. Scene keeps `aspen.ts`. Needs a ruling.
3. **Ocean visibility.** Owner notes reportedly conflict on whether the ocean shows from the start camera. Those notes are not in this repo, so this is not resolved here. The brief requires the ocean visible on the +Z side.
4. **Resolution.** Default 2560x1440, fallback 1920x1080. 4K is out of scope for this pass.

## Run it locally (Windows, Intel Arc A750, Ryzen 5 3600, 32 GB)

The container has no GPU and falls back to SwiftShader. A750 hardware rendering should be much faster. Measure before committing to a full run.

1. Install Node 22 LTS, git, and ffmpeg. Update the Intel Arc driver and Chrome.
2. `git clone -b aspen-master-handoff https://github.com/LuminousInk/cuby-studio-variant-b.git`
3. `cd cuby-studio-variant-b/live`, then `npm ci`. Then `npm i --no-save playwright` and `npx playwright install chromium`. Don't commit a `package.json` change.
4. Set `RENDERS` to a folder with plenty of space. The default `/home/user/renders` does not exist on your machine.
5. `render.mjs` hard-codes `--use-angle=swiftshader`. Add a `--gpu` flag that drops the swiftshader args and uses `--use-angle=d3d11` on Windows. Check WebGL2 is available first.
6. Run `node tools/aspen-master/cam_path.mjs`, then smoke render frames 0, 390 and 779 at 1280x720. View them against the spec.
7. Time three frames at 2560x1440. If a frame takes more than about 12 s, use 1920x1080.
8. Finish the remaining briefs in order: choreo, fly, QA. These are not written yet. The briefs are the spec.
9. Keep renders and MP4s out of git.

## Rules

- No deploy, no publish, no credits or paid generation.
- Never touch the forbidden inputs above.
- Don't change the house spec or camera silently. Log every deviation in `CONFLICTS.md`.
- Don't claim a gate passed without the numbers in `QA.md`.
- Push only code and docs to a new branch, not to `main`.
