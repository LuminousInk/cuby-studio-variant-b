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

The in-app Credits panel lists the Variant A furniture imported from Sketchfab via Objaverse (CC BY 4.0),
Poly Haven (CC0), and the Khronos glTF Sample Assets (CC0). The source records are in
`live/src/furniture/modelCredits.json`. To reproduce these files, run
`node assets-pipeline/import-studio-furniture.mjs /path/to/variant-a/studio` from the repository root.
The importer reuses Variant A's optimized web models and packs geometry, textures, and mobile LODs into one JSON per model.

Poly Haven (all CC0 1.0). Pipeline: `fetch.mjs` (MODELS `f_*` entries -> cache glTF, dedup/flatten/weld,
meshopt simplify, 1024/512 px webp, meshopt) -> `.furn-src` -> `pack.mjs` -> `.furn-out/models/f_<type>.json`
-> `live/public/assets/models/`. Run `node assets-pipeline/lods.mjs live/public/assets/models` after replacing models to rebuild the LODs.
The size estimates below are for the original geometry and WebP payloads.

| Key | Source | Licence | Tris | Front | Packed size |
|---|---|---|---|---|---|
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
| `f_stagingPlant` | [Potted Plant 04](https://polyhaven.com/a/potted_plant_04) | 93 KB |
| `f_stagingVase` | [Ceramic Vase 04](https://polyhaven.com/a/ceramic_vase_04) | 55 KB |

## Framed art

The Art Institute of Chicago supplies the images under CC0. Each API record has `is_public_domain=true`. The app ships 800 px (long edge) WebPs made from the museum’s IIIF images. Rebuild them with `node art.mjs`. [AIC Open Access](https://www.artic.edu/open-access/open-access-images)

| AIC ID | Work | Artist |
|---|---|---|
| [4374](https://www.artic.edu/artworks/4374) | Maisaka: The Ferry at Imagiri | Utagawa Hiroshige |
| [10926](https://www.artic.edu/artworks/10926) | Mishima: Morning Mist | Utagawa Hiroshige |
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

## Interior wall finishes

The wall finish atlas (`live/public/assets/tex/wall-finishes.webp`) contains
sRGB base color, OpenGL tangent normals, and linear AO/roughness/metalness.
The original surface recipes and derived maps are dedicated to the public domain
under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
They incorporate [Plaster 001](https://ambientcg.com/a/Plaster001),
[Concrete 034](https://ambientcg.com/a/Concrete034), and [Carpet 016](https://ambientcg.com/a/Carpet016)
from ambientCG, and [White Oak Veneer](https://polyhaven.com/a/white_oak_veneer)
and [Natural Walnut Veneer](https://polyhaven.com/a/natural_walnut_veneer) from Poly Haven. Run
`python assets-pipeline/wall_finishes.py` from the repository root to rebuild it.

LA Rebuild uses original tileable normal and roughness maps for honed stone,
polished stone, and bouclé. The oak relief follows the grain of the bundled
`oak_floor.bin`. Run `python assets-pipeline/la_surface_detail.py` to rebuild
the four CC0 1.0 packs.

## Offline Studio still dressing

The still renderer decodes and instances these existing assets. The source models and maps are [Poly Haven CC0 1.0](https://polyhaven.com/license).

| Use | Poly Haven models |
|---|---|
| Grass and border shrubs | [Grass Medium 01](https://polyhaven.com/a/grass_medium_01), [Shrub 02](https://polyhaven.com/a/shrub_02), [Shrub 04](https://polyhaven.com/a/shrub_04) |
| Low-water planting | [Didelta Spinosa](https://polyhaven.com/a/didelta_spinosa), [Othonna Cerarioides](https://polyhaven.com/a/othonna_cerarioides), [Wild Rooibos Bush](https://polyhaven.com/a/wild_rooibos_bush) |
| Trees and stones | [Island Tree 01](https://polyhaven.com/a/island_tree_01), [Island Tree 02](https://polyhaven.com/a/island_tree_02), [Pine Sapling Small](https://polyhaven.com/a/pine_sapling_small), [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01) |

The paths reuse Sandy Gravel and the interior details use the existing staging bowl, book and potted plant credited above.
