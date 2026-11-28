TASK=exterior-styles. Read tools/agents/COMMON.md first and follow it.
Goal: exterior design that feels like Sims 4 build mode. Replace the current exterior finish options with two slots,
"Primary style" and "Secondary style" (which walls are primary/secondary comes from each home's cladding zones; keep a
sensible default per home), plus Roof, Trim/Frames and Accent. Each style slot offers ~12+ diverse options with real
PBR textures (CC0 Poly Haven/ambientCG; pack/replace textures to respect the 512-file cap): 3-4 woods (cedar, charred
shou sugi ban, white oak, ipe), 3 metals (charcoal standing seam, galvalume, corten/weathering steel), smooth stucco,
limewash, painted board-and-batten/shiplap (several colours), 2 faux brick (white-washed, red/painted), 2 masonry/stone
(stacked ledgestone, limestone ashlar), board-formed concrete, fluted/ribbed panels. Each option gets a colour/tint
variant row where it makes sense.
Sims-style interaction: a swatch grid of rendered material balls (generate them at runtime offscreen), instant apply
with a short tasteful transition, AND a paint tool: tap/click any exterior wall face in 3D (hover highlight) to apply
the selected material to just that wall, eyedropper to pick a wall's material, undo/redo; per-wall overrides saved in
the share code. Remove ALL price/extra-cost labels from exterior style choices (they cost nothing). Remove the
time-of-day selector from the Design tab (time of day stays available from the sun button). White-on-glass UI,
phone-first. Verify each home with several combinations (screenshots phone + desktop), no console errors,
gemini-qa "does this exterior customisation feel like a polished Sims-style builder and do the materials look real?".
