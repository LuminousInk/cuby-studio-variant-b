TASK=exterior-materials. Read tools/agents/COMMON.md first and follow it.
Goal: exteriors that read as a real photographed Palisades home, not a game. Today cladding, roofs and glass are flat.
Lean on CC0 libraries (Poly Haven, ambientCG — fetch via assets-pipeline/fetch.mjs `tex` mode into
live/public/assets/tex/, ≤1024 px webp, ≤ 10 MB added in total; credit in assets-pipeline/CREDITS.md) and three.js
built-ins. Materials live in src/engine/materials.ts (`pbr(...)`, finish catalogues SIDING_FINISHES etc.), geometry in
src/builder/ (walls.ts, roofs.ts, openings.ts).
1. Cladding: real wood siding (cedar, vertical/horizontal board and batten with gaps in the normal map), charcoal
   standing-seam / insulated metal panels with crisp seams and slight anisotropic sheen, stucco/plaster, stone veneer,
   board-formed concrete; correct real-world scale via world-space or per-wall UVs (no stretching, no visible tiling —
   macro variation as lawnMaterial does).
2. Roofs: standing-seam metal with seams and gentle roughness variation; flat-roof membranes/gravel; fascia and gutters.
3. Windows and doors: frame depth and reveals, mullions, sills, black anodised frames with edge highlights, glass that
   reflects the sky (env) with Fresnel while letting lit interiors show through at dusk/night; sliding-door tracks.
4. Subtle weathering: AO-driven grime at the base of walls and under eaves, roof streaks, nothing dirty-looking.
5. Keep the design-panel finish swapping working (all finishes in the catalogues must still apply and look right).
Verify every home's hero/front/aerial (phone low + desktop high) and 17.5 h golden hour; gemini-qa "do these
exteriors look like real photographs? what looks CG?" and fix the top findings. Regenerate materials goldens.
