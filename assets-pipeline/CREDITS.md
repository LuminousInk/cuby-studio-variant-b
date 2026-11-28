# Asset credits

All third-party assets in Cuby Live are CC0 (public domain) unless noted. Attribution is not required but recorded here.

## Exterior building finishes

Poly Haven scans, all CC0 1.0. Rebuild the 1024 px color, OpenGL normal and packed AO/roughness/metal WebPs
with `node fetch.mjs tex cedar_siding board_siding stucco_exterior stone_veneer board_concrete`.
The WebPs are written to one `tex/<key>.bin` file per set.

| Key (public/assets/tex) | Source | Adaptation |
|---|---|---|
| `cedar_siding` | [Japanese Cedar Planks](https://polyhaven.com/a/japanese_cedar_planks) | Neutralized amber cast and reinforced the scanned board joints in the normal map |
| `board_siding` | [Weathered Plank Siding](https://polyhaven.com/a/weathered_plank_siding) | Lightened horizontal timber for exterior stain choices |
| `stucco_exterior` | [White Stucco 02](https://polyhaven.com/a/white_stucco_02) | Base maps for the stucco tint catalogue |
| `stone_veneer` | [Stacked Stone Wall](https://polyhaven.com/a/stacked_stone_wall) | Lightened and desaturated for limestone-colored veneer |
| `board_concrete` | [Wood Textured Concrete](https://polyhaven.com/a/wood_textured_concrete) | Neutralized cast concrete with horizontal form marks |
| `gravel_light` (reused) | [Gravel Floor 02](https://polyhaven.com/a/gravel_floor_02) | Scaled as fine roof ballast |

The painted panels, pitched roof coating and welded membrane maps are generated in `live/src/engine/materials.ts`.

The Design catalog uses the following Poly Haven CC0 1.0 scans. The color, OpenGL normal and packed
AO/roughness/metal tiles are distributed in three WebP sheets. Rebuild from the repository root with
`NODE_USE_ENV_PROXY=1 node assets-pipeline/exterior-textures.mjs`.

| Style | Source | Adaptation |
|---|---|---|
| Standing seam | [Box Profile Metal Sheet](https://polyhaven.com/a/box_profile_metal_sheet) | Neutralized and lightened the scanned profile for coil-coat colors |
| Galvalume, ribbed panels | [Corrugated Iron 02](https://polyhaven.com/a/corrugated_iron_02) | Neutralized for mill-finish steel and scaled down the profile for ribbed panels |
| Weathering steel | [Rusty Metal](https://polyhaven.com/a/rusty_metal) | Oxidized steel with horizontal panel joints |
| Limewash | [White Plaster 02](https://polyhaven.com/a/white_plaster_02) | Lightened plaster base for mineral tints |
| Red brick | [Red Brick](https://polyhaven.com/a/red_brick) | Scaled to running-bond veneer |
| Whitewashed brick | [Whitewashed Brick](https://polyhaven.com/a/whitewashed_brick) | Tintable limewashed veneer |
| Limestone ashlar | [White Sandstone Bricks](https://polyhaven.com/a/white_sandstone_bricks) | Neutral stone scan for an ivory limestone appearance |
| Painted shiplap | [Wood Plank Wall](https://polyhaven.com/a/wood_plank_wall) | Neutralized timber for opaque paint tints |
| Board and batten | [White Oak Veneer](https://polyhaven.com/a/white_oak_veneer) | Scanned grain with generated batten edges |

Cedar and shou sugi ban share the Japanese Cedar Planks scan with different grain scale and tones.
White oak uses [Oak Wood Planks](https://polyhaven.com/a/oak_wood_planks). Ipe is a visual adaptation of
[Wood Floor Deck](https://polyhaven.com/a/wood_floor_deck). Smooth stucco, ledgestone and board-formed concrete
reuse the corresponding authored scans above.

## Coastal Southern California planting (Palisades palette)

| Key (public/assets/models) | Source | Licence | What is used | Original payload estimate |
|---|---|---|---|---|
| `olive`, `olive_lo` | Poly Haven "Island Tree 01", https://polyhaven.com/a/island_tree_01 (api: https://api.polyhaven.com/files/island_tree_01) | CC0 1.0 | trunk + branch meshes (simplified) and bark textures only; the canopy is regenerated (see below) | ~0.55 MB / ~0.45 MB |
| `oak`, `oak_lo` | Poly Haven "Island Tree 02", https://polyhaven.com/a/island_tree_02 | CC0 1.0 | trunk + branch meshes and bark textures only | ~0.45 MB / ~0.4 MB |
| `jacaranda` | Poly Haven "Jacaranda Tree", https://polyhaven.com/a/jacaranda_tree | CC0 1.0 | trunk + branch meshes and bark textures only | ~0.5 MB |

Pipeline (all in this directory): `dl_trees.mjs` (cache the Poly Haven glTF) -> `foliage.mjs` (reduce trunk/branches) -> `canopy.mjs`
(drops the ~1M-triangle leaf cards and grows ~2-3k alpha-tested twig cards where the original leaves were) -> `slim.mjs` (drop normal/ORM maps,
512 px webp, meshopt) -> `pack.mjs` (glTF JSON with inline WebPs). The twig-card textures come from `gen_leaf.py`.

Own work, released CC0:
- `gen_leaf.py` leaf-twig card textures (olive / oak / jacaranda), baked into the tree models above.
- `live/src/landscape/coastal.ts`: procedural, seeded palms (Mexican fan palm, king palm), Italian stone pine, eucalyptus, chaparral clumps, agave, aloe,
  bird of paradise, lavender and rosemary mounds. No textures, no downloads.

Sources considered and not used: Quaternius / Kenney / ambientCG offered no photoreal palms or Mediterranean trees that match the Poly Haven set.

## Modern California home furniture

Poly Haven (all CC0 1.0). Pipeline: `fetch.mjs` (MODELS `f_*` entries -> cache glTF, dedup/flatten/weld,
meshopt simplify, 1024/512 px webp, meshopt) -> `.furn-src` -> `pack.mjs` -> `.furn-out/models/f_<type>.json`
-> `live/public/assets/models/`. Run `node assets-pipeline/lods.mjs live/public/assets/models` after replacing models to rebuild the LODs.
The size estimates below are for the original geometry and WebP payloads.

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

## Listing staging props

Poly Haven scans under [CC0 1.0](https://polyhaven.com/license). The `f_staging*` recipes in `fetch.mjs` extract the individual book and cushion and simplify the small props. Pack the resulting GLBs with `pack.mjs` as for the base furniture. The app uses procedural linen throws and folded towels and a walnut tray.

| Packed key | Source | Size (JSON + WebPs) |
|---|---|---:|
| `f_stagingBasket` | [Wicker Basket 01](https://polyhaven.com/a/wicker_basket_01) | 154 KB |
| `f_stagingBoard` | [Wooden Cutting Board](https://polyhaven.com/a/wooden_cutting_board) | 61 KB |
| `f_stagingBook` | [Book Encyclopedia Set 01](https://polyhaven.com/a/book_encyclopedia_set_01) | 62 KB |
| `f_stagingBowl` | [Wooden Bowl 01](https://polyhaven.com/a/wooden_bowl_01) | 82 KB |
| `f_stagingKettle` | [Vintage Electric Kettle](https://polyhaven.com/a/vintage_electric_kettle) | 124 KB |
| `f_stagingLemon` | [Lemon](https://polyhaven.com/a/lemon) | 45 KB |
| `f_stagingPillow` | [Throw Pillows 01](https://polyhaven.com/a/throw_pillows_01) | 70 KB |
| `f_stagingPlant` | [Potted Plant 04](https://polyhaven.com/a/potted_plant_04) | 93 KB |
| `f_stagingVase` | [Ceramic Vase 04](https://polyhaven.com/a/ceramic_vase_04) | 55 KB |

## Framed art

The Art Institute of Chicago supplies the images under CC0. Each API record has `is_public_domain=true`. The app ships 800 px (long edge) WebPs made from the museum’s IIIF images. Rebuild them with `node art.mjs`. [AIC Open Access](https://www.artic.edu/open-access/open-access-images)

| AIC ID | Work | Artist |
|---|---|---|
| [16568](https://www.artic.edu/artworks/16568) | Water Lilies | Claude Monet |
| [64818](https://www.artic.edu/artworks/64818) | Stacks of Wheat (End of Summer) | Claude Monet |
| [14620](https://www.artic.edu/artworks/14620) | Cliff Walk at Pourville | Claude Monet |
| [87088](https://www.artic.edu/artworks/87088) | Water Lily Pond | Claude Monet |
| [14598](https://www.artic.edu/artworks/14598) | The Beach at Sainte-Adresse | Claude Monet |
| [81537](https://www.artic.edu/artworks/81537) | Bordighera | Claude Monet |
| [16564](https://www.artic.edu/artworks/16564) | Branch of the Seine near Giverny (Mist) | Claude Monet |
| [20530](https://www.artic.edu/artworks/20530) | Rabbit Warren at Pontoise, Snow | Camille Pissarro |
| [56905](https://www.artic.edu/artworks/56905) | Nocturne: Blue and Gold—Southampton Water | James McNeill Whistler |
| [81574](https://www.artic.edu/artworks/81574) | Grey and Silver: Old Battersea Reach | James McNeill Whistler |
| [16487](https://www.artic.edu/artworks/16487) | The Bay of Marseille, Seen from L'Estaque | Paul Cezanne |
| [14556](https://www.artic.edu/artworks/14556) | Auvers, Panoramic View | Paul Cezanne |
| [14561](https://www.artic.edu/artworks/14561) | The Vase of Tulips | Paul Cezanne |
| [8980](https://www.artic.edu/artworks/8980) | Landscape with Two Poplars | Vasily Kandinsky |
| [8987](https://www.artic.edu/artworks/8987) | Painting with Green Center | Vasily Kandinsky |
| [65937](https://www.artic.edu/artworks/65937) | Landscape No. 3, Cash Entry Mines, New Mexico | Marsden Hartley |
| [65925](https://www.artic.edu/artworks/65925) | The Last of New England—The Beginning of New Mexico | Marsden Hartley |
| [65920](https://www.artic.edu/artworks/65920) | Provincetown | Marsden Hartley |
| [90207](https://www.artic.edu/artworks/90207) | Movement No. 10 | Marsden Hartley |
| [64729](https://www.artic.edu/artworks/64729) | Early Morning, Tarpon Springs | George Inness |
| [87045](https://www.artic.edu/artworks/87045) | Still Life with Geranium | Henri Matisse |
| [100476](https://www.artic.edu/artworks/100476) | Beach at Cabasson (Baigne-Cul) | Henri Edmond Cross |
| [109926](https://www.artic.edu/artworks/109926) | Landscape: Window Overlooking the Woods | Édouard Jean Vuillard |
| [16821](https://www.artic.edu/artworks/16821) | Prout's Neck, Evening | Winslow Homer |

## Palisades terrain

The terrain materials and scans below are CC0 1.0. New maps are generated with
`fetch.mjs tex coastal_turf coastal_dry coastal_rock` and are at most 1024 px.
The rock scans use `fetch.mjs models coastal_boulder coastal_outcrop` and
`pack.mjs` for the same-origin glTF JSON with embedded WebP images.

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

## Kitchen and bath

[ambientCG Tiles 010](https://ambientcg.com/view?id=Tiles010) (CC0 1.0) supplies the
glazed backsplash in kitchens and vanities. The 512 px set uses the existing
WebP color and OpenGL normal maps plus packed ambient occlusion and roughness.
