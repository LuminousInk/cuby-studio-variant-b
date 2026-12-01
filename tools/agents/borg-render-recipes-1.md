TASK=borg-render-recipes-1. Read tools/agents/COMMON.md, tools/agents/borg-rules.md, docs/borg/TRIAGE.md and docs/borg/render-recipes.md first.
Start ONLY after studio-renders-2 has merged (it owns tools/stills). Reference repos (MIT, read-only): /home/user/research/borg/08-blender-skills
and /home/user/research/borg/01-openhouse-3d. render-recipes.md is a cheaper-model digest: verify every bpy setting against the bpy
version in our render venv before relying on it.

## Goal
1. Apply the highest-impact recipes to tools/stills so the stills look like a high-end archviz/UE5 still (sky first: clear deep-blue
   gradient, sculpted volumetric clouds, sun glare, haze layers, god rays; then lighting, camera/DOF, AgX look, compositor glare/vignette/
   grain, vegetation instancing, denoise/sample budgets). Re-render the 5 hero stills and 5 compare pairs with the new recipe and keep the
   best of studio-renders-2 where it already beats the recipe.
2. Add a walkthrough-video path: `node tools/stills/video.mjs <home> [--seconds 8] [--fps 12] [--width 960]`: camera path through the home
   from our tour definition (live/src/nav/tourPath.ts / TourPlayer.ts), frames rendered in Cycles at low spp with OIDN, optional
   frame interpolation (ffmpeg minterpolate or blending) to 24 fps, encoded to a small web MP4 (H.264, faststart, <= 6 MB) + WebM + poster.
   Budget: <= 90 minutes of CPU per home at <= 3 threads and `nice`; resumable per frame. If ffmpeg is missing, install a static build
   into a scratch dir (pinned, from a trustworthy source) or use imageio-ffmpeg in the render venv; never into the repo.
3. Put the hero videos on the Studio page: a muted looping `<video>` hero background on desktop only (poster image everywhere else,
   no autoplay on phones or data-saver, respects prefers-reduced-motion), driven by site/demo/public/studio/img/manifest.json.

## Acceptance
- Before/after contact sheets vs studio-renders-2 and vs Variant A (/tmp/cuby-shots/ref-varA); sky statistics reported per still;
  look at every image. One video per home verified frame by frame (extract 6 frames) and size-checked.
- Timing reports; resumable; CPU bounded. THIRD_PARTY_NOTICES.md entries for every recipe adopted (file paths from the skills).
- tsc/vitest/build green; the website test (tools/site/studio-test.cjs) still passes; artifact < 300 files; do not deploy.
