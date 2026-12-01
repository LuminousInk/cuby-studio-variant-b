TASK=walkthrough-720-1. Read tools/agents/COMMON.md, tools/stills/README.md and docs/borg/render-recipes.md (part B: walkthrough video pipeline) first.
Lowest priority overnight task (website only; runs after everything else and only if time allows). The Studio hero walkthrough videos are 640x360 and look soft on a full-width hero.

## Do
1. Re-render the 8-second walkthrough of each public home at 1280x720 with the FINAL furniture, packages and sky recipes (tools/stills/video.mjs and video.py exist from borg-render-recipes-1): render 64 frames
   (8 fps) in Cycles with 8-12 samples + OIDN and interpolate to 24 fps (ffmpeg minterpolate or blend, check for ghosting), loop-friendly, H.264 mp4 (CRF about 24, faststart, yuv420p) and VP9/WebM,
   plus a poster WebP. Camera paths: reuse the tour paths (live/src/nav/tourPath.ts) so each video goes exterior approach, entry, great room, kitchen, primary suite.
2. CPU etiquette: `nice -n 10`, at most 3 threads, each batch of frames under `flock /home/user/wt/night/cpu-heavy.lock`, resumable per frame, total budget at most 3.5 hours for all homes; stop and
   report if a home would exceed its share.
3. Files go to site/demo/public/studio/img/<home>/walkthrough.{mp4,webm} and walkthrough-poster.webp (same names), sizes at most 1.8 MB per mp4; update manifest.json only if the schema needs it.
4. Review at 100 percent: flicker, temporal noise, interpolation ghosts, camera wobble, clipping, floating objects; re-render problem frames.

## Constraints
- Repo only: no deploys, no uploads, no pushes. Do not touch app code or other site files.

## Acceptance
- /tmp/cuby-shots/walkthrough-720-1/: 6 frames per video (contact sheets), the timing table, file sizes, a statement of remaining weaknesses.
