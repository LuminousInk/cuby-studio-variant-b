# Current seating audit

![Neutral studio contact sheet of the nine currently registered seating assets, with original triangle counts and texture dimensions](audit.webp)

The sheet uses the checked-in models and the production glTF loader under artifact-style CSP. Each object uses the same neutral lighting and a camera fitted to its bounds. Triangle and draw counts come from the default scene at full detail. The counts below give model draws before the shadow pass.

| Current key | Triangles | Draws | Texture dimensions | What reads in the studio |
| --- | ---: | ---: | --- | --- |
| `sofa_linen` | 8,995 | 6 | 18 × 512×512 | Detached cushions read clearly, but coarse dark edging dominates the flattened linen. |
| `sofa_beige` | 11,423 | 2 | 1 × 512×512 | Deep loose cushions and wrapped arms are promising. The pale atlas loses contrast between the seat panels and makes the front read as one block. |
| `SheenChair` | 8,995 | 4 | 6 × 512×512, 1 × 512×256 | Good tapered legs and a buttoned seat. The low split back and uniform upholstery limit how it reads in a living-room grouping. |
| `modern_arm_chair_01` | 5,797 | 2 | 6 × 1024×1024 | Good open frame and thin leather pads. The pronounced scan gloss concentrates on the seat. |
| `dining_chair_bentwood` | 5,099 | 1 | 1 × 512×512 | Slender spindles and recognizable bentwood hoop. Highlights wash out the light yellow grain. |
| `bar_stool_wood` | 5,000 | 1 | 3 × 512×512 | Clear round seat and stretchers. Heavy surface variation gives it a distressed pub finish. |
| `bench_upholstered` | 8,246 | 2 | 1 × 512×512 | Bolsters register in silhouette. The pale fabric and narrow gold-brass frame flatten at room scale. |
| `f_outdoorChair` | 3,376 | 1 | 3 × 1024×1024 | Recognizable folding chair with clean slat gaps. Included for inventory coverage. |
| `lounge_chair` | 4,302 | 1 | 3 × 1024×1024 | Deep tufting and swivel base are clear from a distance, with shiny mottling across the leather. |

The catalog registers eight seating keys. The ninth, `lounge_chair`, is placed directly as `model:lounge_chair`. The five CC BY Sketchfab models were re-fetched through Objaverse and rechecked against their primary Sketchfab API records. `SheenChair` is the original CC0 Khronos sample. Both Poly Haven CC0 chairs were re-fetched with their 8K glTF textures. [Current model credits](../../live/src/furniture/modelCredits.json), [Khronos Sheen Chair license](https://github.com/KhronosGroup/glTF-Sample-Assets/blob/main/Models/SheenChair/LICENSE.md), [Poly Haven license](https://polyhaven.com/license)
