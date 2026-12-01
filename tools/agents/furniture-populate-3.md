TASK=furniture-populate-3. Read tools/agents/COMMON.md and tools/agents/furniture-common.md first. You are the INTEGRATOR. The six pack tasks
(furniture-seating-2, -tables-2, -bedbath-2, -kitchen-2, -decor-2, -outdoor-2) have merged: their models are in live/public/assets/models/, their manifests in
live/src/furniture/packs/*.json, their notes in docs/furniture/*.md. The professional-interior recipes are in docs/interiors/*.md and
live/src/furniture/recipes/*.json (california-modern, mountain-modern, desert-modern, modern-farmhouse, palisades-coastal).
Owner's goal: "Bigggg furniture upgrade ... somewhat mirror professionally designed interior rooms. It should look as good as Shapespark."

## Do
1. MERGE PACKS. Fold every pack manifest into live/src/furniture/assetModels.json and the credits into modelCredits.json (no duplicate keys, correct front axis and
   size from the manifest, `studio`/style tags), update the catalog (catalog.ts) with real footprints, snap rules and clearances; validate every model loads
   (a vitest that loads all keys and checks bounding boxes against the manifest, triangles against budget). Remove old models that are no longer referenced
   (keep any still used by a home you did not upgrade) and drop their files from public/ so the artifact stays inside budget (report size before/after).
2. RECIPE-DRIVEN STAGING. Build live/src/furniture/recipeStaging.ts that reads the style recipes and, for each home (map: woodland-modern -> california-modern,
   aspen -> mountain-modern, desert-694 and desert-1118 -> desert-modern, modern-farmhouse -> modern-farmhouse, la-rebuild -> palisades-coastal, others ->
   california-modern), chooses pieces per room type, sizes the rug to the seating group, sets coffee-table distance, lamp and art placement, curtains, plants
   and styling props according to the recipe rules (measurements in the recipes are the source of truth). Different homes must get visibly different sets, and
   the same room type must not repeat the same sofa across homes. Keep the layout solver authoritative for collisions and door clearance; extend the
   solver's footprint data, not its algorithm. Keep manual overrides and the editor's furniture editing intact.
3. RE-RUN layout lint and relayout tools (tools/relayout.mjs, tools/layoutfix.mjs) until every home is clean: no overlaps, no blocked doors or windows, nothing
   clipping walls, rugs under seating, nothing floating. The LA Rebuild private home gets the palisades-coastal recipe in the PRIVATE build only.
3b. VALIDATOR GATE. interior-qa-1 delivers tools/qa/interior-validate.mjs (floating, interpenetration, scale, orientation, fixtures). Your final staging for
   every home and every package must pass it with zero errors; run it after every re-stage and fix the generating rule, not individual objects.
3c. DESIGN PACKAGES ("make the interior design packages better and more professional"). Today only LA Rebuild has selectable interior styles
   (live/src/model/homes/laRebuildStyles.ts: default, japandi, mid-century-modern, coastal, warm-minimal-organic, shown by ui/StylePicker.tsx) and the public homes have
   only palette finishes (INTERIOR_PALETTES). Give EVERY home 3-5 named, professionally coordinated design packages built from the recipes: each package fixes
   a furniture set per room (pieces from the merged packs), wall paint and trim, floor, cabinetry and counters, rug, curtains, art, lamps and styling props,
   all consistent with one recipe's palette and rules, with a distinct identity (a different sofa, table, rug and lighting mood per package, not a recolour).
   Reuse the StylePicker pattern (cards with a palette swatch and a short description, compare, undo) for every home, add the packages to the brochure and
   to the share link state, make switching fast (lazy-load only the pieces of the chosen package, keep the previous package until the new one is ready),
   and upgrade the five existing LA styles with the new furniture and recipe rules (private build only). Descriptions are plain professional language
   (for example "Warm Minimal: limewashed walls, oat boucle sofa, travertine table, ...") and must match what is actually staged.
4. MIRROR CHECK. For each home's living room, kitchen, primary bedroom and bath render the new staging at desktop and phone size under day and golden light
   and compare against the recipe's composition (pieces, proportions, palette, lighting layers). Write docs/furniture/mirror-check.md listing, per room, what
   matches the recipe and what still falls short. Use tools/gemini-qa.mjs for an art-director critique when it is available (it often 429s).
5. PERFORMANCE AND SIZE. Furniture must not add more than 8 percent to the interior frame on the integrated tier (tools/qa/perf-layers.cjs and perf-stages.cjs, ratios);
   medium and low tiers must use the -lod50 variants and lazy per-room streaming; phone draw calls and memory within +10 percent; report load KB per home and the
   total artifact size (hard limits: 511 files, 256 MB per version, 64 MB and 255 entries per publish).
6. CREDITS. The in-app credits panel lists every new model (title, author, licence, link).

## Constraints
- Partition with ui-luxury-1 (a UI redesign running in parallel): it owns styles.css, configurator.css, explore.css, luxury.css, App.tsx chrome, DesignDrawer,
  ExteriorPalette, SurfaceMaterials and Hotspots. You own StylePicker.tsx logic, the staging and the furniture data; put any new package-picker CSS in a NEW file
  ui/style-packages.css that uses the CSS tokens from ui/luxury.css once it has merged (re-sync main before you finish and adopt them).
- Artifact only: no network at runtime, no WASM, no deploys, no pushes. Public build must not contain LA Rebuild data. Never modify the Variant A checkout.
- Do not touch desktop-perf-2 files (groundMaterial, post, quality) or the Showcase/hotspot UI beyond trivial imports.

## Acceptance
- /tmp/cuby-shots/furniture-populate-3/: before/after for every home (living, kitchen, primary, bath; desktop and phone; day and golden), size and perf tables,
  mirror-check.md. Look at every image: the sofas must read as real upholstery, the rooms as styled by a professional, not as a catalogue of unrelated props.
- tsc, vitest, build green; layout lint clean for all homes; tools/qa-journey.cjs and tools/qa/embed-protocol.cjs pass.
