TASK=aspen-master-fly-1. Read tools/agents/COMMON.md first. Depends on aspen-master-scene-1 (merged). Stretch task: produce the 14-second interior flythrough master if the rest of the run is on schedule.

## Goal
Clean 3D interior flythrough of the furnished Aspen house, 14.0 s at 30 fps, no cuts, constant camera speed, same rules as the build master (no easing, no DOF, no motion blur, no fog, no bloom, golden-hour light coming through the glass).

## Camera (section 7)
- Start OUTSIDE on the deck at the great-room sliders, camera about 1.6 m high, looking +Z to -Z into the room.
- Glide at CONSTANT forward speed through the open slider into the great room.
- Then a constant-rate pan of about 25 degrees to the right.
- Continue with no stop: the final frame frames the kitchen island. Keep moving at the same speed until the last frame, do not slow down.
- Write the analytic path in `tools/aspen-master/fly-camera.mjs` with `flyCameraAt(t)`, t in [0, 14]. Assert constant forward speed (within 1 percent) and constant pan rate in the same way as camera.mjs. Write `$RENDERS/aspen-master/fly_cam_path.json`.

## Scene
- The furnished interior from the Aspen spec (live/src/model/homes/aspen.ts plus its furnishing, via the existing builder/furniture code). Coastal Modern finishes, same as the exterior master. Furniture from the app's existing CC0 models is fine. No people.
- Use the same renderer (`tools/aspen-master/render.mjs`) and the same frame format. Output `$RENDERS/aspen-master/fly-frames/NNNN.jpg`.
- Must not draw the floor plan. Nothing that is not in the real house.

## Smoke
Render 0.5 s, 4.0 s, 7.0 s, 10.0 s, 13.5 s at 1280x720 into `$RENDERS/aspen-master/smoke-fly/`. View each (Read). Fix any wall clipping, furniture floating, the camera going through a wall or the pan not reading as a pan. Note that the path may need tuning for the start point to frame the sliders.

## Deliverables
`tools/aspen-master/FLY.md`: the path, timings, the smoke check results, any deviation and why. Commit FLY.md and the code only.

## Rules
No deploy, no push, no network, no credits, no private data (`live/private-assets`, `docs-private`, la-rebuild-parcel.bin, laRebuild*, privateParcel*). No renders in git. Do not change camera.mjs or choreo.mjs.

## Acceptance
Path check passes; five smoke frames viewed and reported; FLY.md written.
