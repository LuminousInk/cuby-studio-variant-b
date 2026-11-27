TASK=terrain-ground. Read tools/agents/COMMON.md first and follow it.
Goal: believable Pacific Palisades ground — groomed lawn and planting beds near the house, dry golden grass and
coastal sage scrub on the hillside, exposed sandstone/rock on steep slopes, crisp paths and driveways, and the house
foundation meeting the ground naturally (no hard seams or floating slabs).
Today: src/landscape/terrain.ts (makeGround/hillside, lawnMaterial with a dry-grass shader beyond DRY_RADIUS, beds,
paths, adaptive grid, far ring, ocean from ocean.ts), lawn.ts (instanced grass blades), vegetation.ts.
Lean on: Poly Haven / ambientCG CC0 terrain textures (grass, dry grass, forest/dirt ground, coastal sand/rock,
gravel, pavers, concrete driveway) fetched with assets-pipeline/fetch.mjs (≤1024 px webp, ≤ 8 MB total, credits);
three.js; Poly Haven CC0 rock models (rock outcrops/boulders: pipeline `models`, ≤ 600 KB each).
Do: splat/blend terrain shading by distance-to-house, slope and noise (lawn → dry grass → dirt → rock), with macro
variation and no visible tiling at aerial distance; slope-based exposed rock; mowing stripes optional; path/drive
edges with soft blends and kerbs; foundation skirt/plinth that follows grade with a gravel or planting edge;
scattered rock outcrops and boulders on the hillside; ground-cover detail near the camera only.
Keep phone low tier triangles/draws at or below today's. Verify hero/aerial for all homes incl. aspen walk-out,
gemini-qa on ground realism. Regenerate only terrain/landscape goldens you intentionally change.
