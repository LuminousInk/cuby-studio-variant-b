# LA Rebuild photographic interiors

Eight named LA interior views use a level camera at 1.32 m, or 1.36 m in the bath. Desktop views use 49–54° vertical FOV. The 390 × 664 phone compositions use 60–68° horizontal FOV with their own camera positions and targets. The view spec and Navigator support vertical lens shift, including stills and saved navigation state. Walking or dragging leaves the authored lens and returns the camera to the regular eye height.

The LA sun path sends daylight through the front windows and shifts the direct-light angle at golden hour. The engine’s room-sized shadow map covers fixed and movable furniture. Blender Cycles and Open Image Denoise supply the indirect transport in the original ten atlas files. Chart filtering smooths low-frequency noise on plaster and cabinets while the engine shades the live sun, material textures, and contacts. Architectural glazing adds a daylight veil upstream of the tone mapper. Low-tier windows activate the neighbourhood roof geometry and higher-detail terrain texture sampling. [Day and golden direct-light comparison](/tmp/cuby-shots/la-rebuild-polish-4/guest-bedroom-sun-comparison.jpg) · [Golden great room](/tmp/cuby-shots/la-rebuild-polish-4/great-room-golden.jpg) · [Night great room](/tmp/cuby-shots/la-rebuild-polish-4/great-room-night.jpg)

The five recipes use distinct beds, casework, mirrors, fittings, chairs, stools, nightstands, and lamps. California Modern has cane and white oak, terracotta textiles, and olive and fiddle-leaf greenery. Warm Minimal uses mushroom limewash, walnut, travertine, curved bouclé, and dried branches. The bathrooms use ivory zellige, terrazzo, sage stack-bond, sea-glass subway, or tadelakt with walk-in glass. The CA Modern rug uses a single jute surface, the Warm Minimal throw has a shorter drop with more clearance at the foot, and the new plaster bake clears the great-room pillar shading. The procedural details reuse Three.js and the existing material library alongside the project’s bundled CC0 Poly Haven assets.

## Matched Cycles view

Both live captures use the exported panorama camera position and a level 54° vertical projection. Four wall patches in the 1600 × 1000 images give mean ΔE76 of **11.41 before and 20.70 after**. Holding L* constant, the chromatic difference falls from **4.05 to 1.19**. Mean wall L* is 44.56 in the panorama, 54.51 in main, and 65.21 in the revised live scene. The revised neutral is closer in hue and the matched live midtones remain brighter. [Matched comparison](/tmp/cuby-shots/la-rebuild-polish-4/great-room-cycles-match.jpg) · [Sample coordinates and data](/tmp/cuby-shots/la-rebuild-polish-4/wall-delta.txt)

## Verification

The production build and TypeScript passed. The 20 Vitest suites passed 152 tests, with the optional layout regeneration skipped. The final camera adjustment passed all 13 viewpoint checks. The only regenerated materials golden is `materials-la-rebuild.json`. The viewpoint clearance file changed only for LA Rebuild. The browser smoke test loaded both named atlases per style, preserved shifted camera state across snapshot restore, returned to normal walk optics on movement, faded the authored bake to zero after a sofa move, and restored it above 0.99 after undo. Golden hour selected its atlas and night faded the daylight bake out. [Test run](/tmp/cuby-shots/la-rebuild-polish-4/tests.log) · [Final viewpoint checks](/tmp/cuby-shots/la-rebuild-polish-4/viewspots-final.log) · [Runtime checks](/tmp/cuby-shots/la-rebuild-polish-4/runtime-lightmaps.log)

The 80–96-sample Cycles bakes use the existing ten images and shared UV payload, with full atlas dimensions from 1,067 × 1,068 to 1,112 × 1,113. The total atlas set fell from 5,911,523 to 5,655,748 bytes. The artifact has 291 published files. [Bake output](/tmp/cuby-shots/la-rebuild-polish-4/bake-publish.log) · [Artifact count](/tmp/cuby-shots/la-rebuild-polish-4/artifact.txt)

| Phone tier | Views | Draw calls, main → revised | Largest view increase | Triangles, main → revised | Median software FPS equivalent |
|---|---:|---:|---:|---:|---:|
| Low | 45 | 2,805 → 2,843 (+1.35%) | +8.47% | 4,006,685 → 4,029,469 | 64.1 → 43.1 |
| Medium | 45 | 4,367 → 4,347 (−0.46%) | +4.71% | 5,853,180 → 5,898,707 | 59.2 → 45.5 |

Frame medians describe synchronized software GL at 195 × 332. The final phone kitchen reframe was remeasured in both tiers. [Per-view data](/tmp/cuby-shots/la-rebuild-polish-4/phone-draw-calls.csv)

## Contact sheets

- [Desktop before and after, captured at high 1600 × 1000](/tmp/cuby-shots/la-rebuild-polish-4/desktop-before-after.jpg)
- [Phone before and after, captured at low 390 × 664](/tmp/cuby-shots/la-rebuild-polish-4/phone-before-after.jpg)
- [Pillar and rug comparison from the polish-3 camera](/tmp/cuby-shots/la-rebuild-polish-4/great-room-pillar-check.jpg)

## Blind review

The five-by-six unlabelled daylight sheets used the exact polish-3 prompt. `gemini-3-flash-preview` was the strongest model that completed the probes. `gemini-3.1-pro-preview` returned a zero-quota response, and `gemini-3.5-flash` and `gemini-3.8-flash` returned service-unavailable responses.

| Model | Desktop matches | Desktop realism | Final phone matches | Final phone realism |
|---|---:|---:|---:|---:|
| `gemini-3.1-flash-lite` | 3/5 | 6.1/10 | 1/5 | 5.9/10 |
| `gemini-3-flash-preview` | 5/5 | 5.3/10 | 3/5 | 3.5/10 |

Before the phone kitchen reframe, the continuity model scored 2/5 and 6.3/10. Flash Preview scored 5/5 and 6.7/10 on that phone sheet. The models cited light wrap, floor contact, specular reflections, and material variation. The joint daylight acceptance gate remains open. [Desktop Flash-Lite](/tmp/cuby-shots/la-rebuild-polish-4/gemini-desktop-gemini-3.1-flash-lite.txt) · [Desktop Flash Preview](/tmp/cuby-shots/la-rebuild-polish-4/gemini-desktop-gemini-3-flash-preview.txt) · [Phone Flash-Lite](/tmp/cuby-shots/la-rebuild-polish-4/gemini-phone-gemini-3.1-flash-lite.txt) · [Phone Flash Preview](/tmp/cuby-shots/la-rebuild-polish-4/gemini-phone-gemini-3-flash-preview.txt)

The supplementary golden-hour phone sheet used all six rooms. Flash-Lite scored 2/5 styles and 5.7/10 realism. Flash Preview scored 2/5 and 5.4/10. Both swapped California Modern, Japandi, and Warm Minimal in the same direction. [Golden phone sheet](/tmp/cuby-shots/la-rebuild-polish-4/golden-phone-after.jpg) · [Golden phone Flash-Lite](/tmp/cuby-shots/la-rebuild-polish-4/gemini-golden-phone-gemini-3.1-flash-lite.txt) · [Golden phone Flash Preview](/tmp/cuby-shots/la-rebuild-polish-4/gemini-golden-phone-gemini-3-flash-preview.txt)

The supplementary desktop golden-hour review used the five windowed rooms. Flash-Lite matched 3/5 styles and rated realism 6.4/10. Flash Preview matched 3/5 and rated realism 4.8/10. The golden-hour results also leave the joint visual gate open. [Golden desktop sheet](/tmp/cuby-shots/la-rebuild-polish-4/golden-desktop-after.jpg) · [Golden desktop Flash-Lite](/tmp/cuby-shots/la-rebuild-polish-4/gemini-golden-desktop-gemini-3.1-flash-lite.txt) · [Golden desktop Flash Preview](/tmp/cuby-shots/la-rebuild-polish-4/gemini-golden-desktop-gemini-3-flash-preview.txt)
