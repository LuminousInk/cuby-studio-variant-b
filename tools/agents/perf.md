TASK=perf. Read tools/agents/COMMON.md first and follow it.

Goal: silky 60 fps on a mid-range phone without losing the look. Today a phone at the `low` tier draws roughly
450-650 draw calls and 1.6-3.5 M triangles per frame (measure: view.cjs `frame` = one frame across all passes, `stats`
= scene pass) for the exterior hero/aerial views — far too much for mobile GPUs (target: ≤ 250 calls, ≤ 600 k
triangles at low tier in exterior views; ≤ 150 calls indoors).

Lean on open source:
- agargaro/instanced-mesh (`@three.ez/instanced-mesh`, MIT, installed): InstancedMesh2 with per-instance frustum
  culling, BVH, LOD levels and shadow LOD — use it for vegetation (src/landscape/vegetation.ts, coastal.ts, lawn.ts
  clumps), rocks, furniture batches where instancing applies.
- three.js BatchedMesh (core) or the existing batching (src/engine/batch.ts) for static meshes.
- gkjohnson/three-mesh-bvh (installed) for fast raycasts (already used) — keep.
- zeux/meshoptimizer / donmccurdy/glTF-Transform (assets-pipeline already uses them) to generate LOD levels for the
  heavy CC0 models (public/assets/models/*.json: trees, furniture `f_*`), e.g. 50%/15% simplifications, loaded per LOD.
Also: find the actual hot spots first (which objects/passes dominate calls and triangles: use renderer.info per pass,
scene traversal stats by name/material), check shadow-map rendering cost (static shadows should not re-render each
frame), probe captures, post-processing passes per tier, and lawn blade counts; cut what doesn't show.

Rules: no visible popping at normal viewing distances; the high tier may keep more detail; keep the static shadow map
correct; still-frame accumulation (post.ts AccumulatePass + Engine.jitter) must keep working. Report a before/after
table per home (woodland-modern, aspen, la-rebuild, desert-694, desert-1118) × (hero, aerial, great) at --phone --q low,
plus desktop --q high hero, with screenshots proving the look didn't degrade (side-by-side), and gemini-qa comparing
before/after for visible quality loss.
