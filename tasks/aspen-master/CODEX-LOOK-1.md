# Codex task: look pass for photoreal shading (pass 3 of Phase 3)

Read first, in full: `docs/aspen-master/COWORK-MASTER-PROMPT.md` (sections 2, 5 and 6), `docs/aspen-master/CHOREO.md`, `docs/aspen-master/SEA.md`, `docs/aspen-master/FOLIAGE.md`, `docs/aspen-master/CREDITS.md`, `tools/aspen-master/blender/still.py`, `tools/aspen-master/blender/foliage.py`, `tools/aspen-master/blender/site_detail.py` and `tools/aspen-master/blender/choreo.py`.

State after CODEX-CHOREO-2 (added by the reviewer before launch):
- CODEX-CHOREO-2 pass 2 is in the working tree (`choreo.py`, `foliage.py`, `still.py`, `CONFLICTS.md`, `docs/aspen-master/CHOREO.md`) and is not committed. Its pass 2 changes are reviewer-verified only in part.
- G3 on the pass 2 code, run by the reviewer on `D:/renders/aspen-master/inputs/aspen-with-site.glb` (sha256 283E490E…F20F4), log `D:/renders/aspen-master/logs/choreo-2-g3.log`:
  - No-pop: 0 failures in 1,362,681 visibility samples. Max simultaneous movers 937.
  - No-float: 0 failures at 3, 7, 11, 15, 18 and 23 s (13, 249, 857, 1212, 1423 and 1462 contacts checked).
  - Garage glass: **0 of 4 attached at 23 s** (`main/walls:glass delivery.062`, `.065`, `.068`, `.071`). This gate FAILS and is a choreography issue. It is out of scope for this look pass. Do not fix it here.
- Nine pass 2 smoke renders are in `D:/renders/aspen-master/choreo-2-smoke/` (GPU, 32 samples). They are the "before" state for this pass. Copy them to `look-1/before/` instead of re-rendering them, if the render settings match.
- Device: use GPU (`--gpu`). The timing check on this machine gave 15.3–16.6 s per frame on GPU and 22.7–22.8 s on CPU at 32 samples, so the CPU-only rule below is out of date.

## Why

The reviewer's verdict on the choreography smoke frames: the build and the motion read correctly, but the picture still looks like a game render. The terrain is an even tan-green with no tonal change, the hills are smooth, the dark trees look smudged and alike, the glass reads as flat black, the sky is generic, and the surfaces have no micro-variation or edge detail. The owner's standard is "as close to photorealistic as possible", close to Unreal Engine 5 or Twinmotion quality.

## Scope

Shading, lighting, environment and vegetation colour only.
- Do not move, add or remove any part, and do not move any plant.
- Do not change the camera, the choreography timing or the sea shader (the sea has its own later pass).
- Do not change the style A finish colours set by CODEX-CHOREO-2 (white board-and-batten walls, black steel frames, charcoal garage doors, light-oak or cedar soffits).
- Surface detail (board grooves, roof seams, frame edges) may be added through bump or normal maps and roughness variation.

## Work list, in priority order

1. **Light.** The sun is already at azimuth -36 degrees and elevation 10 degrees, colour #ffd4a3. Keep those unless a frame shows the light is wrong for golden hour. Check that the lit face is warm and the shadows run long across the lot. If the frames look midday, tune the HDRI and the sun/sky balance, not the sun angle. Pick one HDRI from `D:/renders/aspen-master/assets/` (kloofendal partly cloudy or misty morning) and a rotation that gives a warm low horizon and a clean sky gradient. No haze, no fog, no bloom. Keep AgX, and set exposure once for the whole clip, not per frame.
2. **Terrain shading.** Keep the GLB's terrain mesh. Replace the flat green with dry coastal scrub: mix the Ground110 maps on disk with two scales of procedural noise, so the hills show patches of sage, tan and olive, with lighter ridge lines and darker hollows. The mix depends on world position only, so it is identical in every frame. Keep the graded pad in front of the house cleaner, using Concrete034 with a lower mix.
3. **Trees and shrubs.** Keep positions and sizes. Break up the dark canopies: leaf colour varies with noise, sun-facing edges are a little lighter (a small subsurface value and a brighter tip colour), and no two trees share one exact colour. Nothing should read as black.
4. **House finish detail.** On the white walls, add board-and-batten grooves (a bump or normal pattern at about 300 mm pitch). Add standing-seam ribs on the dark roof edges. Steel frames: metallic 0.9, roughness 0.35. Garage doors: charcoal, roughness 0.5. Soffits: the light-oak or cedar look from Wood051 with vertical grain. Keep this subtle at 1280x720.
5. **Glass.** IOR 1.5, roughness 0.03, a faint blue-green tint in transmission. Glass must reflect the sky. Nothing black.
6. **Neighbour houses.** Keep positions. Add a slight roof-edge tone and colour variation so they are not identical white boxes.

## Gates (report the numbers)

- **Choreography unchanged.** Run the G3 check (`--choreo-report`) and confirm it matches the numbers in the CODEX-CHOREO-2 report: no-pop failures and no-float failures both 0.
- **Before and after.** Render the nine smoke frames (t = 0.8, 3.0, 7.0, 11.5, 15.0, 18.0, 22.0, 25.9 and 26.0) at 1280x720, 32 samples, on GPU (`--gpu`), twice: once from the current state (before) into `D:/renders/aspen-master/look-1/before/`, and once after your changes into `D:/renders/aspen-master/look-1/after/`. Make one review sheet, `D:/renders/aspen-master/review/look-1-sheet.png`, about 1600 px wide, with before and after pairs, and look at it.
- Say what got better and what did not. Name any frame where a surface still reads as one flat colour, where glass is black, or where a canopy is smudged.

## Rules

- Do not commit or push. Leave the changes in the working tree.
- Do not edit `camera.mjs`, `cam_path.json`, or anything under `live/`.
- Read and write only inside this repository folder and under `D:/renders/aspen-master/`.
- No Higgsfield, no credits, no network downloads. Use only the CC0 files already on disk. Do not wait for the fetch tool; it may add files later.
- Use the JPG maps only (Color, Roughness, NormalGL, Displacement, AmbientOcclusion). Do not open the `.blend`, `.usdc`, `.mtlx`, `.tres` or `.zip` files in those folders. They came from downloads and are not needed.
- One headless Blender process at a time. GPU (`--gpu`) for renders.
- If you use a CC0 asset that is not yet in `docs/aspen-master/CREDITS.md`, add its entry. Keep existing entries exactly as they are.

## Final message

The parameters you changed (sun, HDRI and rotation, terrain mix and its scales, vegetation colour ranges, finish detail, glass values), the gate numbers, the sheet path, what you saw in each before and after frame, and what is still wrong. Be exact about what passed and what did not.
