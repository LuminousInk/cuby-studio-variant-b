# Final phone render budget

The production build at `8e1b569` and the updated build were exercised in headed Chromium in the sandboxed artifact viewer with its CSP. Both used the same authored views at 17.5 h. The phone-low runs used iPhone 13 portrait framing and a fixed 292 × 498 render canvas under SwiftShader. The desktop-high runs used a 468 × 292 canvas under Mesa llvmpipe. The totals cover all passes once the sun shadow map and the active room probe had settled.

40 matched phone-low views were measured. 40 met the settled ceilings of 250 draws and 600,000 triangles outdoors and 150 draws indoors. Aspen’s Master Bedroom dropped from 158 to 148 draws and from 435,116 to 361,342 triangles.

## Primary views

Each cell shows **draws / triangles before → after**. Front is the opening view for both Palisades homes. Living is the Great Room equivalent in Palisades 694.

| Home | Phone opening | Phone aerial | Phone Great Room | Desktop high opening |
| --- | ---: | ---: | ---: | ---: |
| Canyon Modern | 149 / 303,486 → 149 / 298,206 | 167 / 316,387 → 167 / 316,387 | 104 / 253,559 → 97 / 172,947 | 584 / 3,289,324 → 584 / 3,289,324 |
| Aspen | 190 / 559,801 → 190 / 559,801 | 194 / 566,207 → 194 / 566,207 | 126 / 453,356 → 112 / 266,414 | 1,042 / 3,953,804 → 1,042 / 3,953,804 |
| L.A. Rebuild | 152 / 255,144 → 152 / 255,144 | 157 / 256,394 → 157 / 256,394 | 98 / 189,929 → 88 / 134,345 | 596 / 2,704,598 → 596 / 2,704,598 |
| Palisades 694 | 144 / 258,182 → 144 / 258,182 | 147 / 238,632 → 147 / 238,632 | 80 / 163,496 → 73 / 126,916 | 560 / 3,873,202 → 560 / 3,873,202 |
| Palisades 1118 | 156 / 317,791 → 156 / 317,791 | 163 / 308,836 → 163 / 308,836 | 98 / 215,714 → 90 / 130,650 | 676 / 4,129,320 → 676 / 4,129,320 |

## All named phone views

| Home | View | Budget | Draws / triangles before | Draws / triangles after |
| --- | --- | --- | ---: | ---: |
| Canyon Modern | Aerial | Outdoor | 167 / 316,387 | 167 / 316,387 |
| Canyon Modern | Front | Outdoor | 162 / 324,872 | 162 / 324,872 |
| Canyon Modern | Porch | Outdoor | 150 / 305,258 | 149 / 299,630 |
| Canyon Modern | Terrace | Outdoor | 149 / 303,486 | 149 / 298,206 |
| Canyon Modern | Bedroom 2 | Indoor | 117 / 266,832 | 107 / 213,582 |
| Canyon Modern | Dining | Indoor | 87 / 204,447 | 82 / 188,581 |
| Canyon Modern | Great Room | Indoor | 104 / 253,559 | 97 / 172,947 |
| Canyon Modern | Kitchen | Indoor | 71 / 211,347 | 60 / 120,869 |
| Canyon Modern | Primary Suite | Indoor | 75 / 201,405 | 71 / 152,251 |
| Aspen | Aerial | Outdoor | 194 / 566,207 | 194 / 566,207 |
| Aspen | Deck | Outdoor | 191 / 564,633 | 191 / 561,537 |
| Aspen | Entry | Outdoor | 196 / 574,619 | 196 / 574,619 |
| Aspen | Walk-out | Outdoor | 190 / 559,801 | 190 / 559,801 |
| Aspen | Great Room | Indoor | 126 / 453,356 | 112 / 266,414 |
| Aspen | Kitchen | Indoor | 112 / 379,315 | 79 / 168,930 |
| Aspen | Lower Suite | Indoor | 126 / 386,072 | 123 / 276,944 |
| Aspen | Master Bedroom | Indoor | 158 / 435,116 | 148 / 361,342 |
| Aspen | On the Deck | Outdoor | 121 / 393,386 | 100 / 170,210 |
| L.A. Rebuild | Aerial | Outdoor | 157 / 256,394 | 157 / 256,394 |
| L.A. Rebuild | Covered Deck | Outdoor | 138 / 252,023 | 138 / 251,045 |
| L.A. Rebuild | Front | Outdoor | 158 / 273,066 | 158 / 273,066 |
| L.A. Rebuild | Front Right | Outdoor | 152 / 255,144 | 152 / 255,144 |
| L.A. Rebuild | Bedroom | Indoor | 69 / 143,464 | 65 / 125,878 |
| L.A. Rebuild | Deck | Outdoor | 81 / 157,643 | 77 / 120,407 |
| L.A. Rebuild | Great Room | Indoor | 98 / 189,929 | 88 / 134,345 |
| L.A. Rebuild | Kitchen | Indoor | 79 / 187,319 | 68 / 142,213 |
| L.A. Rebuild | Master Bedroom | Indoor | 64 / 139,826 | 63 / 111,772 |
| Palisades 694 | Aerial | Outdoor | 147 / 238,632 | 147 / 238,632 |
| Palisades 694 | Front | Outdoor | 144 / 258,182 | 144 / 258,182 |
| Palisades 694 | Porch | Outdoor | 123 / 213,683 | 122 / 193,205 |
| Palisades 694 | Bedroom | Indoor | 68 / 125,987 | 66 / 99,681 |
| Palisades 694 | Kitchen | Indoor | 68 / 138,983 | 61 / 100,187 |
| Palisades 694 | Living | Indoor | 80 / 163,496 | 73 / 126,916 |
| Palisades 1118 | Aerial | Outdoor | 163 / 308,836 | 163 / 308,836 |
| Palisades 1118 | Front | Outdoor | 156 / 317,791 | 156 / 317,791 |
| Palisades 1118 | Terrace | Outdoor | 143 / 270,818 | 141 / 270,142 |
| Palisades 1118 | Bedroom 2 | Indoor | 79 / 200,462 | 74 / 127,956 |
| Palisades 1118 | Great Room | Indoor | 98 / 215,714 | 90 / 130,650 |
| Palisades 1118 | Kitchen | Indoor | 79 / 200,948 | 69 / 123,798 |
| Palisades 1118 | Primary | Indoor | 74 / 185,471 | 68 / 105,381 |

## Aspen refresh measurements

A shadow refresh retains offscreen casters because they can cast into the live camera’s view. The room-probe pass retains its own camera and scene geometry. The low tier continues to render one cube face per frame. The live main pass benefits from culling during the probe refresh.

| Aspen, 17.5 h | Draws / triangles before → after |
| --- | ---: |
| Walk-out first sky and sun-shadow refresh, all passes | 419 / 1,119,024 → 419 / 1,119,024 |
| Master Bedroom sun-shadow refresh, all passes | 272 / 803,763 → 272 / 803,763 |
| Master Bedroom peak room-probe frame, all passes | 303 / 847,184 → 293 / 773,410 |
| Master Bedroom settled | 158 / 435,116 → 148 / 361,342 |

The earlier Aspen follow-up ran its own matched builds and captured the verified wide portrait Walk-out at 12 h. It recorded 183 draws and 571,158 triangles for that pose. Its settled golden-hour Entry, Deck, Aerial and Master Bedroom results were 189 / 586,820, 184 / 573,552, 187 / 577,272 and 148 / 441,723. On first bedroom capture it recorded a 257 / 821,902 sun-shadow frame and a 282 / 853,863 room-probe peak. The follow-up also gives the replay of the older five-home sweep poses and the peak after a time-of-day drag. [Aspen phone render budget follow-up](followup-mobile-render-budget-report.md)

## Implementation and verification

- The low tier uses Three.js (MIT) frustum and bounding-box tests on the static shell and furniture. It trims contiguous offscreen indices at the ends of existing merged furniture draws. The renderer restores visibility and draw ranges after the live camera render. Materials, textures, lighting and lightmap layouts are preserved.
- The render loop applies culling, the batch builder stores part bounds, and the furniture catalog enables those bounds on low. The batching regression test exercises culling and restoration as the camera moves. [Engine](../../live/src/engine/Engine.ts) · [Batching](../../live/src/engine/batch.ts) · [Furniture catalog](../../live/src/furniture/catalog.ts) · [Batching tests](../../live/src/engine/batch.test.ts)
- In Aspen’s Master Bedroom, furniture fell from 74 to 69 draws and from 313,835 to 241,745 triangles. The shell fell from 48 to 43 draws and from 15,497 to 13,813 triangles. The settled frame includes three post-processing draws. Terrain and planting counts stayed at 10 and 18 draws, respectively.
- The phone profile recorded no missing assets, browser errors or CSP violations. Typecheck and the production build passed. Vitest passed 165 tests with one skipped, and the subsequent targeted batching run passed all three tests. No goldens were regenerated. The production output contains 500 files.
- The matched phone stills had a maximum mean absolute RGB difference of 0.0946 on a 0–255 scale. A visual review of the paired stills and Gemini’s comparison found no visible regression. [Paired stills](/tmp/cuby-shots/perf-final/compare) · [Gemini review for Aspen and Canyon](/tmp/cuby-shots/perf-final/compare/gemini-aspen-canyon.log) · [Gemini review for L.A. Rebuild and the Palisades homes](/tmp/cuby-shots/perf-final/compare/gemini-la-palisades.log)
- Raw frame, pass and object counts are available for both builds. [Before profiles](/tmp/cuby-shots/perf-final/before) · [After profiles](/tmp/cuby-shots/perf-final/after)
- Canyon Modern’s desktop accumulation reached five samples in both builds. [Desktop still comparison](/tmp/cuby-shots/perf-final/compare/woodland-modern-high-hero.png)
- Five synchronized software frames in Aspen’s Master Bedroom sampled 0.57 → 1.39 FPS at 292 × 498 under concurrent host load. Physical-phone FPS remains unverified. [Software timing](/tmp/cuby-shots/perf-final/timed)
- Browser smoke covered selecting Aspen’s lower floor in Plan, returning to Walk, adjusting the time slider and selecting Midday. The sky and shadow refresh reached 322 / 814,099 before the Master Bedroom settled at 148 / 361,342. [Lower-floor Plan still](/tmp/cuby-shots/perf-final/interaction/aspen-lower-plan.png) · [Smoke profile](/tmp/cuby-shots/perf-final/interaction/smoke.json)
