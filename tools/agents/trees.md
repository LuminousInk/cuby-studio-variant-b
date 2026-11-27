TASK=trees. Read tools/agents/COMMON.md first and follow it.

Goal: trees that read as real Southern California trees at both hero and aerial distance, by integrating
dgreenheck/ez-tree (`@dgreenheck/ez-tree`, MIT — procedural trees with bark/leaf textures and presets).

Today: src/landscape/vegetation.ts places species from each home's `site.trees` / `site.forest`
(TreeSpec['species'] in src/model/spec.ts: palm, kingPalm, stonePine, olive, oak, eucalyptus, jacaranda, chaparral,
plus legacy names), using CC0 Poly Haven trunks with twig-card canopies (olive/oak/jacaranda models in
public/assets/models) and procedural ones in src/landscape/coastal.ts (palms, stone pine, eucalyptus, chaparral, agave...).
The canopies look blobby/blotchy; trunks and leaves don't look like real trees.

1. Study ez-tree's API and presets (node_modules/@dgreenheck/ez-tree: Tree, TreeOptions, presets, how bark/leaf
   textures are referenced — they must end up as files in the Vite build loaded by relative URL, CSP-safe).
2. Create tuned ez-tree options per species: coast live oak (broad, dense dark-green rounded canopy, dark furrowed bark),
   olive (silver grey-green small leaves, gnarled multi-stem trunk, ~5-7 m), Italian stone pine (tall bare trunk, flat
   umbrella canopy), lemon-scented/blue gum eucalyptus (tall, pale peeling smooth bark, sparse drooping blue-green
   leaves), jacaranda (spreading, lavender-purple bloom). Keep the procedural palms in coastal.ts unless ez-tree does
   them better. Use seeded variation (3-4 variants per species) so instances differ.
3. Performance: generate variants once at load, then instance them (InstancedMesh per variant for branches and leaves),
   with a cheaper far variant (fewer leaves/branch levels) or a billboard impostor for the background `forest` scatter.
   Leaves alpha-tested + alphaToCoverage (see src/engine/models.ts foliage handling) and casting into the static shadow
   map. Wind sway via the shared `windUniforms` (src/landscape/lawn.ts) — Engine freezes uTime when the camera is still.
   On the phone `low` tier, total frame triangles must not exceed today's (measure first).
4. Wire it into vegetation.ts behind the existing species names so home specs don't need changes (you may tune scales).

Verify woodland-modern, la-rebuild and desert-694 (hero + aerial views, phone low and desktop high), plus close-ups
of each species (jump the camera near a tree with --actions eval of engine.camera / engine.nav). Run gemini-qa on hero,
aerial and close-ups asking specifically about tree realism; iterate until trees are convincing. Run
`npx vitest run src/landscape` and keep it green (regenerate only landscape goldens your change intends).
