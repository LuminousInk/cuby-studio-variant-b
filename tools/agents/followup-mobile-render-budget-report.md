# Aspen phone render budget

The production build was profiled with `tools/view.cjs --phone --q low --profile` in the sandboxed viewer. The matched stills use the iPhone 13 portrait profile, a 292 × 498 render canvas, and headed Chromium with SwiftShader. The settled totals below include the main render and post-processing. Physical-phone frame timing remains unverified because no device was connected.

## Sweep camera replay

The original sweep used an earlier build. The replay uses its camera positions and FOVs, including the verified wide Walk-out pose at 12 h.

| View | Hour | Sweep calls | Replay calls | Sweep triangles | Replay triangles |
| --- | ---: | ---: | ---: | ---: | ---: |
| Walk-out, wide portrait | 12 | 273 | 183 | 697,881 | 571,158 |
| Entry | 17.5 | 267 | 180 | 670,142 | 584,214 |
| Deck | 17.5 | 263 | 184 | 670,936 | 573,552 |
| Aerial | 17.5 | 276 | 187 | 702,909 | 577,272 |

[Sweep logs](/tmp/cuby-shots/qa-sweep/before/phone-low/capture.jsonl) · [Verified portrait Walk-out log](/tmp/cuby-shots/qa-sweep/verified/phone-low/capture.jsonl) · [Replay profiles](/tmp/aspen-render-budget/profiles/final/recorded/results.json)

## Matched production builds

These runs compare this worktree before and after the changes, with each view at the same pose and exposure. The outdoor ceiling is 250 draws and 600,000 triangles. The indoor ceiling is 150 draws.

| View | Hour | Draw calls before → after | Triangles before → after |
| --- | ---: | ---: | ---: |
| Walk-out, wide portrait | 12 | 270 → 183 | 670,604 → 571,158 |
| Walk-out, wide portrait | 17.5 | 270 → 183 | 670,604 → 571,158 |
| Entry | 17.5 | 276 → 189 | 686,266 → 586,820 |
| Deck | 17.5 | 261 → 184 | 656,795 → 573,552 |
| Aerial | 17.5 | 274 → 187 | 676,718 → 577,272 |
| Master Bedroom | 17.5 | 192 → 148 | 433,424 → 441,723 |

The Master Bedroom has 145 scene draws and three post-processing draws in the settled frame. The total triangle increase comes from batching bed plants across variants. Their combined bounds submit more off-camera triangles where a variant could previously be culled. Furniture draws and triangles both fell in the same frame.

The matched stills preserve the full Walk-out façade, deck stairs, retaining edges, hillside planting and bedroom finishes. [Still comparisons](/tmp/aspen-render-budget/compare/aspen-phone-low.jpg) · [Before profiles](/tmp/aspen-render-budget/profiles/before/matrix/results.json) · [After profiles](/tmp/aspen-render-budget/profiles/matched/matrix/results.json)

Gemini flagged the Entry ground aliasing and questioned the Aerial shadows and bedroom contact shading. The paired PNGs show the same ground pattern, shadow shapes and contact shading in both builds. Mean absolute RGB differences at the five stations ranged from 0.015 to 0.062 on the 0–255 channel scale. [Automated visual review](/tmp/aspen-render-budget/compare/gemini-matched.log)

## Largest draw groups

| Group | View | Draw calls before → after | Triangles before → after |
| --- | --- | ---: | ---: |
| Searsia, rooibos, othonna and succulent scans | Wide Walk-out | 64 → 8 | 43,340 → 43,340 |
| Furniture and staging | Wide Walk-out and Aerial | 124 → 93 | 492,134 → 392,688 |
| Staged book paper | Wide Walk-out | 1 → 1 | 38,798 → 5,814 |
| Staged wicker baskets | Wide Walk-out | 1 → 1 | 17,172 → 2,304 |
| Terrain, including paths and the hillside context | Wide Walk-out | 10 → 10 | 47,204 → 47,204 |
| Lawn blades | Deck | 1 → 1 | 11,296 → 11,296 |
| Furniture and staging | Master Bedroom | 99 → 73 | 338,212 → 313,811 |
| Linen batches | Master Bedroom | 4 → 3 | 61,076 → 61,076 |
| Wood batches | Master Bedroom | 2 → 1 | 40,996 → 40,996 |
| Glazing | Master Bedroom | 2 → 2 | 210 → 210 |

The low tier batches the bed scans by material while retaining each plant placement, variant and texture. Staging uses smaller meshes baked with the existing glTF-Transform and meshoptimizer pipeline. The low tier also uses existing compact table and nightstand meshes and shares opaque furniture and unbaked fixture hardware draws across floors. Atlas receivers remain per level. The lawn and hillside geometry retain their authored detail.

## First Master Bedroom capture

| Frame | Before, draws / triangles | After, draws / triangles |
| --- | ---: | ---: |
| Shadow refresh on room entry, all passes | 333 / 817,745 | 257 / 821,902 |
| Shadow pass within that frame | 141 / 384,321 | 109 / 380,179 |
| Peak frame during room probe capture, all passes | 974 / 2,621,458 | 282 / 853,863 |
| Probe pass within that peak frame | 740 / 2,187,530 | 134 / 412,140 |
| Settled, all passes | 192 / 433,424 | 148 / 441,723 |

The low tier renders one cube face per frame and filters the completed cube in a seventh frame. The filtering frame has 190 draws across all passes. The last completed map stays active when the same room is refreshed. The sky lights the room until its first probe is ready. A change of room or lighting restarts partial captures.

## View change and time scrub

The browser selected Master Bedroom from the Great Room viewpoint controls at 12 h, then scrubbed the Time of day slider to 17.5 h. The settings and room changed through the app controls in both builds.

| Interaction | Before, draws / triangles | After, draws / triangles |
| --- | ---: | ---: |
| Peak in the camera flight outside shadow and probe refresh | 199 / 437,644 | 151 / 445,688 |
| Peak during first room capture | 974 / 2,621,458 | 282 / 853,863 |
| Peak after releasing the slider | 974 / 2,621,458 | 305 / 822,418 |
| Settled after the time scrub | 192 / 433,424 | 148 / 441,723 |

The 151-draw flight frame includes 148 scene draws and three post-processing draws. After releasing the slider, the 305-draw peak includes the sky update and the 109-draw sun-shadow refresh. The probes follow over the subsequent frames.

[View and time stills](/tmp/aspen-render-budget/compare/navigator-and-time.jpg) · [Before interaction profile](/tmp/aspen-render-budget/profiles/before/interaction/results.json) · [After interaction profile](/tmp/aspen-render-budget/profiles/shipping/interaction/results.json)

The production build and typecheck passed. Vitest passed 156 tests with one skipped. The browser reported no console errors, CSP violations or missing assets in the reported runs.
