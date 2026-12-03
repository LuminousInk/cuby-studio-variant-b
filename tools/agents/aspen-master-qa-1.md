TASK=aspen-master-qa-1. Read tools/agents/COMMON.md first. Depends on aspen-master-choreo-1 (merged). Final task of the overnight master run.

## Goal
Run the master QA gates on the rendered build frames and assemble the deliverable video. Write what passed and what did not. Do not fake a pass.

## Inputs
- `$RENDERS/aspen-master/frames/NNNN.jpg` (the full build render, 780 frames, produced by render.mjs; it may be missing frames if the render is still running; report what exists).
- `$RENDERS/aspen-master/cam_path.json`, `tools/aspen-master/CHOREO.md`, `tools/aspen-master/CONFLICTS.md`, `tools/aspen-master/TIMING.md`.
- Optional: `$RENDERS/aspen-master/fly-frames/` if the flythrough finished (see FLY.md).

## Gates (master prompt section 6)
1. Camera constant-speed check from cam_path.json (reuse camera.mjs check).
2. Frame-to-frame check: mean absolute difference (or SSIM via ffmpeg `ssim` filter or a small Python/Pillow script) between consecutive frames. Flag any spike above 3x the median and list it with the frame number. Explain each spike (a visible foreground part moving is OK; a background jump is a defect).
3. Static-scene check: a background crop (terrain, ocean, sky) must not change beyond the camera motion. Use a reproject test or a tiled diff on the far background. Report.
4. Contact sheet every 1.3 s (every 39 frames) into `$RENDERS/aspen-master/qa/contact-build.jpg`. Look at it yourself. Check: no lumber, no solar panels, no machinery, no floating or intersecting parts, no part popping in.
5. Loop closure: the last frame vs frame 0 (plus the pose of 360 degrees): identical camera pose and finished building. Report the mean difference.

## Assemble
- `tools/aspen-master/assemble.sh`: `ffmpeg -framerate 30 -i frames/%04d.jpg -c:v libx264 -crf 14 -pix_fmt yuv420p -g 30 -bf 0 -an aspen-build-master.mp4`. Output to `$RENDERS/aspen-master/`. Also write `manifest.json` with every asset: frame count, resolution, render times (from timing.jsonl), seed values, gate results, file sizes, and the tool versions.
- Check the file size: report it. Keep the MP4 under 32 MiB if it is for the site (the site limit in section 10). If it is over, say so and record the size. Do not re-encode to hide a failure.
- Also write `$RENDERS/aspen-master/aspen-build-frames.tar` is NOT needed. Frames stay as JPEG.

## Deliverables
- `tools/aspen-master/QA.md`: each gate, pass/fail, the numbers, spike list with explanations, the contact-sheet verdict, file sizes.
- `tools/aspen-master/assemble.sh`, and the final `$RENDERS/aspen-master/manifest.json` and `aspen-build-master.mp4`.

## Rules
No deploy, no push, no network, no credits, no private data, no renders in git. Do not edit the scene, choreo or camera code to make a gate pass; if a gate fails, report it and stop.

## Acceptance
All five gates run with numbers recorded; QA.md, the assembled MP4 (or an explicit reason it was not assembled) and manifest.json are written; the final report says plainly which gates passed.
