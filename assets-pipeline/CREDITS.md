# Asset credits

All third-party assets in Cuby Live are CC0 (public domain) unless noted. Attribution is not required but recorded here.

## Coastal Southern California planting (Palisades palette)

| Key (public/assets/models) | Source | Licence | What is used | Packed size (json + webp) |
|---|---|---|---|---|
| `olive`, `olive_lo` | Poly Haven "Island Tree 01", https://polyhaven.com/a/island_tree_01 (api: https://api.polyhaven.com/files/island_tree_01) | CC0 1.0 | trunk + branch meshes (simplified) and bark textures only; the canopy is regenerated (see below) | ~0.55 MB / ~0.45 MB |
| `oak`, `oak_lo` | Poly Haven "Island Tree 02", https://polyhaven.com/a/island_tree_02 | CC0 1.0 | trunk + branch meshes and bark textures only | ~0.45 MB / ~0.4 MB |
| `jacaranda` | Poly Haven "Jacaranda Tree", https://polyhaven.com/a/jacaranda_tree | CC0 1.0 | trunk + branch meshes and bark textures only | ~0.5 MB |

Pipeline (all in this directory): `dl_trees.mjs` (cache the Poly Haven glTF) -> `foliage.mjs` (reduce trunk/branches) -> `canopy.mjs`
(drops the ~1M-triangle leaf cards and grows ~2-3k alpha-tested twig cards where the original leaves were) -> `slim.mjs` (drop normal/ORM maps,
512 px webp, meshopt) -> `pack.mjs` (models/<key>.json + <key>_N.webp). The twig-card textures come from `gen_leaf.py`.

Own work, released CC0:
- `gen_leaf.py` leaf-twig card textures (olive / oak / jacaranda), baked into the tree models above.
- `live/src/landscape/coastal.ts`: procedural, seeded palms (Mexican fan palm, king palm), Italian stone pine, eucalyptus, chaparral clumps, agave, aloe,
  bird of paradise, lavender and rosemary mounds. No textures, no downloads.

Sources considered and not used: Quaternius / Kenney / ambientCG offered no photoreal palms or Mediterranean trees that match the Poly Haven set.
