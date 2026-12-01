# Seating pack

The pack supplies indoor seating for five home styles. Each model is in metres with its origin centered on the floor under its footprint. The front faces +Z. The [manifest](../../live/src/furniture/packs/furniture-seating-2.json) gives the actual width, depth and height, intended rooms, mesh and texture sizes, and publication credits. The [current seating audit](audit.md) gives the baseline.

## Style references

The professional `docs/interiors` and `live/src/furniture/recipes` directories were absent in this worktree. The selections use the checked-in house proportions and finish palettes, together with the following interiors.

| Style | Seating and proportions |
| --- | --- |
| California modern | A 2.4–2.7 m pale linen or curved bouclé sofa, a rounded tub chair and cane or padded oak dining seats. Keep backs low near glazing and leave room around the chaise. The Experimental Ranch pairs a deep sectional with sculptural dining chairs. [Experimental Ranch](https://www.marmol-radziner.com/experimental-ranch-interiors/) |
| Mountain modern | A 2.8 m chaise sectional or saddle-leather three-seater, a contoured leather or moss-green oak lounge, and solid oak dining seats. The broad, low sofa fits the Aspen great room. Sky View pairs a cloud-like sofa with contoured leather chairs and earth-colored textiles. [Sky View Residence](https://olsonkundig.com/projects/sky-view-residence/) |
| Desert modern | A 1.84 m two-seater for the compact plan, a low rounded sofa for a larger room, and shaped oak dining seats with a warm leather lounge or a low bench. Harvey House uses a mid-century lounge and ottoman with a low bench and timber accents. [Harvey House](https://www.marmol-radziner.com/harvey-house-interiors/) |
| Modern farmhouse | A straight linen sofa or deeper chaise sectional, a moss-green timber-frame armchair, rounded paper-cord dining seats, and a rusty upholstered entry bench. The farmhouse plan calls for a 2.58 m three-seater, upholstered dining seats and three island stools. [Modern Farmhouse plan](../../live/src/model/homes/modernFarmhouse.ts), [Carpenter slipcovered sofa](https://lookbook-shoppe.amberinteriordesign.com/spring-2024-shoppe-amber-interiors/product/33722597) |
| Palisades coastal | Loose warm linen, low ivory bouclé, open cane and bent oak, with a soft ottoman or fabric pouf. The Palisades references use loose upholstered seating, woven accents and accessible counter seating within open rooms. [The Palisades](https://www.patrickediger.com/portfolio/-the-palisades), [Ritz Cove](https://www.marmol-radziner.com/ritz-cove-interiors/) |

## Pack contents

| Key | Type | Styles | W × D × H (m) | Tris / LOD 50 | Largest map | KiB / LOD 50 | License and source | Selection |
| --- | --- | --- | --- | ---: | ---: | ---: | --- | --- |
| `se_sofa_deep_linen` | sofa | california-modern, palisades-coastal, modern-farmhouse | 2.72 × 1.055 × 0.84 | 27,596 / 12,415 | 1024 px | 932 / 245 | CC BY 4.0 · [Feathers 5 Seat, mohitoz](https://sketchfab.com/3d-models/feathers-5-seat-fbadc209177641978444636641a6d515) | Deep loose cushions and a low wrapped arm. Reprocessed the original Feathers mesh and added a tiled rough-linen normal and fabric sheen. |
| `se_sofa_saddle_leather` | sofa | mountain-modern, desert-modern, california-modern | 2.42 × 0.94 × 0.89 | 4,620 / 2,103 | 1024 px | 663 / 104 | CC BY 4.0 · [Brown leather couch - Game Ready, AntiquesScanning](https://sketchfab.com/3d-models/brown-leather-couch-game-ready-755f277a88714148a90f5750f59bacd3) | Warm saddle-brown three-seater with individually rolled cushions, short stained feet and removable-looking linen pillows. |
| `se_sectional_chaise` | sectional | mountain-modern, california-modern, modern-farmhouse | 2.86 × 1.87 × 0.9 | 28,980 / 13,040 | 1024 px | 722 / 302 | CC BY 4.0 · [Gray L-Shaped Couch, AleixoAlonso](https://sketchfab.com/3d-models/gray-l-shaped-couch-f3a71dc05afb46f8a2fae64eba0acc64) | Low modular seating run with a left chaise as seen from the front, creased back cushions and a slim exposed leg line. |
| `se_sofa_compact` | sofa | desert-modern, palisades-coastal, modern-farmhouse | 1.84 × 0.84 × 0.77 | 10,104 / 4,546 | 1024 px | 378 / 125 | CC BY 4.0 · [Sofá - IKEA NOCKEBY, Filipe.Soares](https://sketchfab.com/3d-models/sofa-ikea-nockeby-db5d6bbf7f34482ca1be89456fcc4070) | Compact two-seater with blue-grey upholstery, double-track arm panels and tailored cushion piping. |
| `se_sofa_curved_boucle` | sofa | california-modern, desert-modern, palisades-coastal | 2.43 × 1.1 × 0.67 | 25,760 / 11,592 | 512 px | 520 / 225 | CC BY 4.0 · [Sofa from MRS Collection by Roman Plyus, sdsketch](https://sketchfab.com/3d-models/sofa-from-mrs-collection-by-roman-plyus-5c123f31ae894d5db5b82a546998b92a) | Asymmetric low curved sofa with a continuous upholstered plinth and a warm looped-yarn finish. |
| `se_lounge_saddle` | armchair | mountain-modern, desert-modern, california-modern | 0.84 × 0.89 × 0.99 | 6,148 / 2,766 | 1024 px | 411 / 130 | CC0 · [Mid Century Lounge Chair, Kuutti Siitonen](https://polyhaven.com/a/mid_century_lounge_chair) | Full-resolution version of the mid-century leather swivel lounge. Retains the button tufting, shell and separate tilt stand silhouette. |
| `se_chair_boucle_swivel` | armchair | california-modern, palisades-coastal, desert-modern | 0.79 × 0.79 × 0.83 | 10,288 / 4,628 | 1024 px | 393 / 160 | CC BY 4.0 · [Dublin Chair, Aliosa](https://sketchfab.com/3d-models/dublin-chair-763c5061112d4432addd898b5f4a17ae) | Ivory bouclé tub with a low wraparound back and a slim dark swivel base. Isolated the light chair and refinished its shell. |
| `se_chair_olive_oak` | armchair | mountain-modern, modern-farmhouse, desert-modern | 0.73 × 0.79 × 0.78 | 13,799 / 6,381 | 1024 px | 1325 / 260 | CC BY 4.0 · [366 Armchair, hectopod](https://sketchfab.com/3d-models/366-armchair-97e53f749df14e8c9de7a22bf99be753) | Tapered stained frame with a fine moss-green upholstery weave and separate seat and back silhouettes. |
| `se_chair_linen_sling` | armchair | palisades-coastal, california-modern, modern-farmhouse | 0.79 × 0.79 × 0.74 | 4,588 / 2,064 | 1024 px | 352 / 101 | CC BY 4.0 · [Comfy Accent Chair, Spookyghostboo](https://sketchfab.com/3d-models/comfy-accent-chair-6af67a3dba544b7aa7cb9cebf46f74bb) | Loose warm-grey linen cushions in an open slender steel frame. Suits a relaxed coastal living room or bedroom reading corner. |
| `se_dining_padded_oak` | diningChair | california-modern, palisades-coastal, modern-farmhouse | 0.59 × 0.55 × 0.79 | 12,568 / 5,649 | 1024 px | 1377 / 337 | CC BY 4.0 · [Chat Oak with Polster Chair, furnny](https://sketchfab.com/3d-models/chat-oak-with-polster-chair-6ec35e96b81c4e738ed3a45ed75aa44c) | Upholstered seat with a sweeping open oak back and slim steel legs. The back leaves a clear sightline across a dining table. |
| `se_dining_wishbone` | diningChair | palisades-coastal, california-modern, modern-farmhouse | 0.55 × 0.55 × 0.77 | 13,682 / 6,288 | 1024 px | 1328 / 285 | CC BY 4.0 · [Wishbone Chair, abrucki](https://sketchfab.com/3d-models/wishbone-chair-bc4aabcd1f0e432fb93b04fcc8464b71) | Rounded wishbone rail over a natural paper-cord seat. The thin wood sections keep dining groups visually open. |
| `se_dining_sculpted_oak` | diningChair | mountain-modern, desert-modern, modern-farmhouse | 0.51 × 0.51 × 0.82 | 12,420 / 5,588 | 1024 px | 377 / 163 | CC BY 4.0 · [Soborg Oak Wooden Chair, ¡Jacques](https://sketchfab.com/3d-models/soborg-oak-wooden-chair-b905d354b1554d4399db1db5346ce895) | Sculpted backed oak side chair with a shaped seat pan and tapered splayed legs. |
| `se_stool_counter_leather` | barStool | mountain-modern, desert-modern, california-modern | 0.46 × 0.42 × 0.95 | 6,844 / 3,085 | 1024 px | 396 / 134 | CC BY 4.0 · [Counter Stool 01, Dominik Lebiedowicz](https://sketchfab.com/3d-models/counter-stool-01-72772460843d443bbe16f9ede0572c6b) | Dark upholstered counter stool with a slim stitched back, stained wood frame and a steel foot rail. Seat approximately 0.66 m. |
| `se_stool_woven_bar` | barStool | palisades-coastal, california-modern | 0.41 × 0.46 × 1.065 | 13,231 / 5,726 | 1024 px | 743 / 266 | CC BY 4.0 · [Rattan Bar Stool, MozzarellaARC](https://sketchfab.com/3d-models/rattan-bar-stool-bc4012a451524c9d9f98c42cd6c60f61) | Open cane seat and back over a narrow dark frame. Bar-height seat approximately 0.78 m. |
| `se_stool_ocher_counter` | barStool | modern-farmhouse, desert-modern | 0.45 × 0.43 × 0.98 | 12,878 / 5,794 | 1024 px | 1095 / 313 | CC BY 4.0 · [Dima upholstered barstool, Andriano Milanovic](https://sketchfab.com/3d-models/dima-upholstered-barstool-2be0e4efd95d4b9b9740eeeaae318af6) | Ochre padded shell over tapered wood legs and a ring footrest. Source display plane removed. |
| `se_bench_upholstered` | bench | modern-farmhouse, california-modern, desert-modern | 1.38 × 0.43 × 0.47 | 636 / 284 | 1024 px | 384 / 63 | CC BY 4.0 · [upholstered bench, alixbaur](https://sketchfab.com/3d-models/upholstered-bench-70c2c16114654e7e924f6254d4143c80) | Rust-toned upholstered entry or foot-of-bed perch with soft stitched corners and a tapered timber frame. |
| `se_bench_oak_loop` | bench | palisades-coastal, mountain-modern | 1.36 × 0.44 × 0.45 | 1,978 / 891 | 1024 px | 753 / 154 | CC BY 4.0 · [Modern Bench 1, Elasta Kristya](https://sketchfab.com/3d-models/modern-bench-1-caa4515e36444e4c8c100296463e83c1) | Pale timber slats roll over the front edge above an open satin-metal sled base. |
| `se_ottoman_oat` | ottoman | california-modern, mountain-modern, palisades-coastal | 0.53 × 0.53 × 0.43 | 10,961 / 5,066 | 1024 px | 667 / 190 | CC BY 4.0 · [Ottoman, songthuong](https://sketchfab.com/3d-models/ottoman-12087c690ee24ac799d4f2ee26dc4f04) | Round oatmeal ottoman with a welted tufted lid and a fine vertical upholstery seam. |
| `se_pouf_channel` | pouf | palisades-coastal, modern-farmhouse, california-modern | 0.59 × 0.59 × 0.3 | 5,520 / 2,483 | 512 px | 233 / 81 | CC BY 4.0 · [Designer Pouf Ottoman 01, Raphael Escamilla](https://sketchfab.com/3d-models/designer-pouf-ottoman-01-1f47f62607204b56a4746216bc2c4b05) | Low soft sage pouf with gathered channels and a narrow woven stripe. |
| `se_office_ribbed_leather` | officeChair | universal | 0.64 × 0.62 × 0.92 | 8,022 / 3,675 | 1024 px | 485 / 171 | CC BY 4.0 · [Herman Miller - Eames Aluminum Chair, Photonic Studio](https://sketchfab.com/3d-models/herman-miller-eames-aluminum-chair-4f6c2ce177ff47168c447756b9ed2e82) | Low-backed ribbed leather task chair with an open aluminium frame and a five-caster base. |

## Placement and credits

| Existing key | Suggested pack key | Placement difference |
| --- | --- | --- |
| `sofa_linen` | `se_sofa_compact` | Compact two-seater with a 0.84 m depth. |
| `sofa_beige` | `se_sofa_deep_linen` | Same original design with a deeper 1.055 m footprint, more cushion geometry and linen microdetail. |
| `SheenChair` | `se_chair_boucle_swivel` | Wraparound chair with a larger seat and swivel base. |
| `modern_arm_chair_01` | `se_chair_olive_oak` | Timber frame with a lower back and more compact footprint. |
| `dining_chair_bentwood` | `se_dining_sculpted_oak` or `se_dining_wishbone` | Choose shaped oak for a compact dining group or paper cord for a more open back. |
| `bar_stool_wood` | `se_stool_counter_leather` or `se_stool_ocher_counter` | Counter-height seating. Use `se_stool_woven_bar` for higher bars. |
| `bench_upholstered` | `se_bench_upholstered` | Same bench role with a simpler timber frame and warm red upholstery. |
| `model:lounge_chair` | `se_lounge_saddle` | Same scan with full source geometry, less aggressive normal strength and a floor-centered placement. |

The chaise extends on the viewer's left when facing the sectional. Keep the full 1.87 m depth clear there. The office and small stools are authored at their final scale. The recipes applied neutralization, rescaling, material adjustments and mesh reduction to the credited originals. Added surface detail uses Poly Haven rough linen and the project's CC0 looped-yarn maps. [Poly Haven Rough Linen](https://polyhaven.com/a/rough_linen), [Bouclé source generator](../../assets-pipeline/la_surface_detail.py)

The full and `-lod50` files are self-contained packed glTF. The production loader can read either key directly. For automatic tier selection, register a compatible packed LOD layout during integration. The current loader treats a `modelLods.json` entry with `primary: 0` as an embedded variant.

## Repacking and review

The [source recipes](../../tools/furniture-seating/recipes.json) identify the raw file paths, Sketchfab UID or Poly Haven slug, authored dimensions, and source material adjustments. Fetch Sketchfab UIDs from Objaverse after checking the primary Sketchfab license. Fetch the resolution specified by the Poly Haven filename and all associated glTF resources. Keep the source directory outside the checkout. [Objaverse download index](https://huggingface.co/datasets/allenai/objaverse), [Poly Haven license](https://polyhaven.com/license), [CC BY 4.0 terms](https://creativecommons.org/licenses/by/4.0/)

Run the packer from the repository root and supply the raw source directory as the second argument.

```sh
node assets-pipeline/pack-seating.mjs tools/furniture-seating/recipes.json /path/to/raw \
  live/public/assets/models live/src/furniture/packs/furniture-seating-2.json
```

The neutral studio sheets, 1.5 m detail tiles, shortlist and delivery report are in `/tmp/cuby-shots/furniture-seating-2/`.
