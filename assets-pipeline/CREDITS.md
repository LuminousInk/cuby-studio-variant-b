# Asset credits

All third-party assets in Cuby Live are CC0 (public domain) unless noted. Attribution is not required but recorded here.

## Exterior building finishes

Poly Haven scans, all CC0 1.0. Rebuild the 1024 px color, OpenGL normal and packed AO/roughness/metal WebPs
with `node fetch.mjs tex cedar_siding board_siding stucco_exterior stone_veneer board_concrete`.

| Key (public/assets/tex) | Source | Adaptation |
|---|---|---|
| `cedar_siding` | [Japanese Cedar Planks](https://polyhaven.com/a/japanese_cedar_planks) | Neutralized amber cast and reinforced the scanned board joints in the normal map |
| `board_siding` | [Weathered Plank Siding](https://polyhaven.com/a/weathered_plank_siding) | Lightened horizontal timber for exterior stain choices |
| `stucco_exterior` | [White Stucco 02](https://polyhaven.com/a/white_stucco_02) | Base maps for the stucco tint catalogue |
| `stone_veneer` | [Stacked Stone Wall](https://polyhaven.com/a/stacked_stone_wall) | Lightened and desaturated for limestone-colored veneer |
| `board_concrete` | [Wood Textured Concrete](https://polyhaven.com/a/wood_textured_concrete) | Neutralized cast concrete with horizontal form marks |
| `gravel_light` (reused) | [Gravel Floor 02](https://polyhaven.com/a/gravel_floor_02) | Scaled as fine roof ballast |

The painted panels, pitched roof coating and welded membrane maps are generated in `live/src/engine/materials.ts`.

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

## Modern California home furniture

Poly Haven (all CC0 1.0). Pipeline: `fetch.mjs` (MODELS `f_*` entries -> cache glTF, dedup/flatten/weld,
meshopt simplify, 1024/512 px webp, meshopt) -> `.furn-src` -> `pack.mjs` -> `.furn-out/models/f_<type>.json` + `<key>_N.webp`
-> `live/public/assets/models/`. Size = json + referenced webps.

| Key | Source | Licence | Tris | Front | Packed size |
|---|---|---|---|---|---|
| `f_sofa` | Sofa 02, https://polyhaven.com/a/sofa_02 | CC0 1.0 | 2452 | +z | 231 KB |
| `f_armchair` | Modern Arm Chair 01, https://polyhaven.com/a/modern_arm_chair_01 | CC0 1.0 | 8023 | +z | 469 KB |
| `f_coffeeTable` | Modern Coffee Table 01, https://polyhaven.com/a/modern_coffee_table_01 | CC0 1.0 | 4052 | | 260 KB |
| `f_diningChair` | Dining Chair 02, https://polyhaven.com/a/dining_chair_02 | CC0 1.0 | 19371 | +z | 425 KB |
| `f_diningTable` | Round Wooden Table 01, https://polyhaven.com/a/round_wooden_table_01 | CC0 1.0 | 7775 | | 261 KB |
| `f_barStool` | Metal Stool 01, https://polyhaven.com/a/metal_stool_01 | CC0 1.0 | 6667 | | 200 KB |
| `f_nightstand` | Side Table 01, https://polyhaven.com/a/side_table_01 | CC0 1.0 | 2479 | | 119 KB |
| `f_dresser` | Drawer Cabinet, https://polyhaven.com/a/drawer_cabinet | CC0 1.0 | 17155 | | 423 KB |
| `f_plantPot` | Potted Plant 02, https://polyhaven.com/a/potted_plant_02 | CC0 1.0 | 12539 | | 386 KB |
| `f_plantPot_2` | Potted Plant 04, https://polyhaven.com/a/potted_plant_04 | CC0 1.0 | 8195 | | 258 KB |
| `f_vase` | Ceramic Vase 01, https://polyhaven.com/a/ceramic_vase_01 | CC0 1.0 | 9266 | | 132 KB |
| `f_vase_2` | Ceramic Vase 03, https://polyhaven.com/a/ceramic_vase_03 | CC0 1.0 | 10022 | | 205 KB |
| `f_tableLamp` | Industrial Pipe Lamp, https://polyhaven.com/a/industrial_pipe_lamp | CC0 1.0 | 7046 | | 217 KB |
| `f_books` | Book Encyclopedia Set 01, https://polyhaven.com/a/book_encyclopedia_set_01 | CC0 1.0 | 21082 | | 559 KB |
| `f_outdoorChair` | Outdoor Table Chair Set 01, https://polyhaven.com/a/outdoor_table_chair_set_01 | CC0 1.0 | 3376 | -z | 267 KB |

Notes:
- `f_outdoorChair` is a single chair (`..._chair_01` node) extracted from the 3-object set and recentered at the origin.
- `f_books` floors at ~21k triangles (many small components); kept under the 1.2 MB budget.
- Skipped `floorLamp`: no floor lamp model exists in the Poly Haven catalogue (only `industrial_pipe_lamp`, a table lamp).

## Palisades terrain

The terrain materials and scans below are CC0 1.0. New maps are generated with
`fetch.mjs tex coastal_turf coastal_dry coastal_rock` and are at most 1024 px.
The rock scans use `fetch.mjs models coastal_boulder coastal_outcrop` and
`pack.mjs` for the same-origin glTF JSON and WebP files.

| Key | Source | Use |
|---|---|---|
| `coastal_turf` | [ambientCG Grass 004](https://ambientcg.com/view?id=Grass004) | Irrigated turf, color and normal |
| `coastal_dry` | [Poly Haven Grass Ground](https://polyhaven.com/a/grass_ground) | Dry grass and exposed thatch, color |
| `coastal_rock` | [Poly Haven Rock 06](https://polyhaven.com/a/rock_06) | Striated sandstone on steep banks, color |
| `coastal_boulder` | [Poly Haven Namaqualand Boulder 03](https://polyhaven.com/a/namaqualand_boulder_03) | 1,620 triangles, 185 KB packed |
| `coastal_outcrop` | [Poly Haven Rock Face 02](https://polyhaven.com/a/rock_face_02) | 543 triangles, 235 KB packed |

Reused surfaces are [Forest Ground 01](https://polyhaven.com/a/forrest_ground_01),
[Brown Mud Leaves 01](https://polyhaven.com/a/brown_mud_leaves_01),
[Dry River Pebbles](https://polyhaven.com/a/dry_river_pebbles),
[Clean Pebbles](https://polyhaven.com/a/clean_pebbles),
[Sandy Gravel](https://polyhaven.com/a/sandy_gravel),
[Gravel Floor 02](https://polyhaven.com/a/gravel_floor_02),
[Grey Stone Path](https://polyhaven.com/a/grey_stone_path),
and [ambientCG Concrete 034](https://ambientcg.com/view?id=Concrete034).
