# Cuby Studio Variant B — overnight plan

Goal: a finished, photoreal, polished product (not a game look) by assembling proven open-source projects.
Codex (ChatGPT) does ~95% of the implementation; DeepSeek (OpenCode Go) takes small UI/text jobs; Gemini 3.5 Flash
is the art-director reviewer every agent runs on its screenshots; Claude orchestrates, reviews and publishes.

## How the night runs
- Every task is a brief in `tools/agents/<task>.md` (shared rules: `tools/agents/COMMON.md`), worked by one Codex agent
  in its own git worktree `/home/user/wt/<task>` (branch `<task>`).
- `tools/agents/night/runner.sh` keeps up to 3 agents running (memory limit), starts the next queued task when a slot
  frees, and integrates each finished task: sync with `main` (Codex resolves conflicts) → gate (typecheck, full test
  suite with no new failures vs `main`, production build, headed smoke test of two homes with zero console errors) →
  one Codex repair attempt if the gate fails → merge into `main`. Rate-limited Codex runs are retried after a pause.
- Claude wakes on every merge/failure (and on a heartbeat): reviews screenshots, republishes the artifact, re-queues or
  re-briefs failed work, adds follow-up tasks.

## Already done today (merged)
camera-controls navigation · Aspen home from the architect PDF · Holodeck layout solver + relayouts · takram
atmosphere sky, real sun path, ocean · ez-tree trees · Poly Haven furniture · liquid-glass UI · still-frame TAA.

## In flight
plan2d (konva 2D plan editor, react-planner/Sweet Home 3D style) · interiors (realism-effects SSR, contact AO, PBR
furniture textures) · perf (@three.ez/instanced-mesh, LODs) · trees follow-up (palms, chaparral, bed plants) ·
brochure (jsPDF, DeepSeek).

## Queue (priority order) and the open source each leans on
1. exterior-materials — Poly Haven / ambientCG PBR cladding, standing-seam metal, roofing, concrete, stone; world-space
   UVs; window depth, mullions, real glass; subtle weathering.
2. terrain-ground — splat-mapped Palisades terrain (lawn / dry grass / dirt / rock) from Poly Haven textures,
   slope rock, foundation blending, Poly Haven rock outcrops, ground-cover scatter.
3. decor-art — Poly Haven decor dressing per room type; real public-domain art in frames (Art Institute of Chicago
   CC0 API); cushions, throws, kitchen and bath accessories.
4. lighting-post — three-good-godrays sun shafts, LUT colour grading (postprocessing LUT3DEffect), auto-exposure,
   bloom/lens tuning, night landscape and interior lighting design.
5. lightmaps — baked interior GI (three-gpu-pathtracer + xatlas UV2 at build time), Shapespark-style soft light.
6. ux-motion — motion (Framer Motion) transitions, progressive loading poster, gallery of rendered home cards,
   onboarding hints, gesture hints.
7. tour — cinematic guided tour per home (camera-controls + Catmull-Rom splines), captions, autoplay.
8. photo-mode — three-gpu-pathtracer denoise/DoF/physical sky, preset shots, PNG export through downloads.
9. configurator — option packages and pricing summary, saved/shared configurations, before/after compare slider
   (img-comparison-slider style), inspired by kolonatalie/3d-product-configurator and threepipe configurator plugins.
10. qa-sweep — end-to-end QA of every home/view/tier/time of day; fix visual bugs (floating, z-fighting, clipping,
    light leaks, UI overlaps); file follow-ups.
11. perf-final — re-profile after everything merged; hit the phone budget again.

## Guard rails
Strict artifact CSP (no WASM/eval/data: fetch at runtime), phone-first budgets, no new dependencies without approval
(pre-installed: takram atmosphere/clouds/geospatial, camera-controls, ez-tree, konva, jspdf, @three.ez/instanced-mesh,
three-good-godrays, motion, xatlas-three/xatlasjs for bake-time only), goldens only change where intended, every
external asset CC0/MIT/Apache with credits in assets-pipeline/CREDITS.md.
