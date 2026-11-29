# LA Rebuild lighting and interior polish

LA Rebuild selects a Cycles atlas set for the active interior style. The day and golden-hour sets include the furnished house in the transport calculation. Floors, walls, ceilings, fitted fixtures, and rugs receive the result. Loose furniture casts occlusion and retains live room reflections, direct light, and floor contact shadows. Build/Buy edits fade the bake out. Undo restores the authored lighting when the layout matches again.

Each style has two lossless RGBE WebPs and a deflated UV slice in the shared `uv.bin`. The manifest records the layout signature and slice for each style. The existing bake tool runs Blender Cycles and denoises with Open Image Denoise. The bake projections and source assets for the other homes are unchanged. No third-party artwork or geometry was added.

California Modern uses warm white oak, travertine, linen, bouclé, cane, terracotta textiles and ceramics, an organic stone coffee table, plaster bell pendants, and original olive-and-clay abstracts. The bath uses a wide doorway composition with the vanity, mirror, and shower. A wall flange and exposed drop pipe make the rain head's support visible.

## Verification

- The Vite artifact has 288 files, up from 280 on `main` at `6087532`. The LA bake payload is 3,143,088 bytes, up 2,632,697 bytes across eight additional files. California Modern and Coastal used 64 samples per pass. Japandi, Mid-Century Modern, and Warm Minimal/Organic used 32. All ten maps were denoised and packed losslessly after RGBE quantization.
- The production browser bound both named textures for each of the five styles. Moving the sofa faded the bake to 0, and undo restored the authored root and a weight above 0.99. Golden hour selected the golden atlas at weight 1. Night faded the day preset out. [Browser proof](/tmp/cuby-shots/la-rebuild-polish-2/lighting-browser-proof.json)
- TypeScript and the Vite production build passed. The 10 Vitest suites passed 97 tests with the optional layout regeneration case skipped. Coverage includes styles, viewpoint composition, lightmaps, Build/Buy, brochure, materials and home goldens, layout lint, staging, and batching. Only the LA Rebuild materials golden changed. [Test output](/tmp/cuby-shots/la-rebuild-polish-2/tests.txt)
- Woodland Modern and Modern Farmhouse great rooms were checked at matched high-tier views. Their native 1600 × 1000 images differ by averages of 0.0002 and 1.45 per 8-bit color channel respectively. The strongest differences in the LA matched images are at the ceiling-wall joins, kitchen cabinet bases, and floor under the furniture. The reference panoramas have warmer wood and heavier shadows. [Other-home regressions](/tmp/cuby-shots/la-rebuild-polish-2/other-homes-before-after.jpg) · [Cycles comparison](/tmp/cuby-shots/la-rebuild-polish-2/cycles-matched-views.jpg)

## Contact sheets

Each sheet covers the Living Room, Kitchen, Dining, Primary Suite, Guest Bedroom, and Bath. The source renders are 1600 × 1000 at desktop high and 390 × 664 at phone low. The utility views cover the primary closet, garage, hall, and deck.

- [Desktop before and after](/tmp/cuby-shots/la-rebuild-polish-2/desktop-before-after.jpg)
- [Phone before and after](/tmp/cuby-shots/la-rebuild-polish-2/phone-before-after.jpg)
- [Phone utility views](/tmp/cuby-shots/la-rebuild-polish-2/phone-utility-before-after.jpg)

## Phone rendering

The frame comparison covers nine views in each of the five styles. It compares steady frames with the same quality tier and viewport. The new Bath shot retains its wider framing. The refined renderer omits exterior draws when the full camera frustum faces into LA's windowless bath, which reduces the draw cost of that shot.

| Tier | Frames | Draw calls before → after | Largest per-frame increase | Triangles before → after | Software GL median fps equivalent |
|---|---:|---:|---|---:|---:|
| Low | 45 | 2,840 → 2,806 (−1.20%) | California Modern Dining, 70 → 74 (+5.71%) | 4,140,231 → 4,008,221 | 43.9 → 67.6 |
| Medium | 45 | 4,449 → 4,368 (−1.82%) | California Modern Living, 120 → 128 (+6.67%) | 6,503,186 → 5,854,204 | 41.5 → 68.0 |

The software frame timings include the application render and GPU synchronization at a 195 × 332 buffer and vary with shader warm-up and shared CPU load. [Per-view measurements](/tmp/cuby-shots/la-rebuild-polish-2/phone-draw-calls.csv)

## Gemini review

Gemini 3.1 Flash-Lite reviewed both final unlabelled contact sheets. It independently identified three of the five styles in each sheet. The overall realism scores were 5.6/10 on desktop and 4/10 on phone, so the requested joint style-identification and realism gate remains open.

| Intended style | Desktop identification | Desktop realism | Phone identification | Phone realism |
|---|---|---:|---|---:|
| California Modern | Japandi | 5/10 | Coastal | 4/10 |
| Japandi | California Modern | 6/10 | Japandi | 4/10 |
| Mid-Century Modern | Mid-Century Modern | 6.5/10 | Mid-Century Modern | 4/10 |
| Coastal | Coastal | 5.5/10 | California Modern | 4/10 |
| Warm Minimal/Organic | Warm Minimal/Organic | 5/10 | Warm Minimal/Organic | 4/10 |
| Overall | | 5.6/10 | | 4/10 |

The phone run with style definitions supplied scored 6.1/10 overall and swapped California Modern with Warm Minimal/Organic. Its row scores were 6, 6.5, 6, 6, and 6. An earlier phone sheet scored 6.5/10 overall and identified only Coastal correctly. The desktop detail sheet scored 5.4/10 and also swapped California Modern with Warm Minimal/Organic. The Matched Cycles review before the final contact-shadow and material adjustments scored 4.5/10 for the live great room and 5/10 for the live kitchen. Gemini repeatedly cited weak photographic surface detail and soft grounding. [Final desktop review](/tmp/cuby-shots/la-rebuild-polish-2/gemini-desktop-blind.txt) · [Final phone review](/tmp/cuby-shots/la-rebuild-polish-2/gemini-phone-blind.txt) · [Phone cue review](/tmp/cuby-shots/la-rebuild-polish-2/gemini-phone-cue-check.txt) · [Desktop detail review](/tmp/cuby-shots/la-rebuild-polish-2/gemini-desktop-detail-lite.txt)

## P2 findings

| ID | Status | Outcome |
|---|---|---|
| CAM-06 | Already fixed | Living and bedroom drapes and kitchen and bedroom shades were added in polish-1. |
| CAM-08 | Fixed | Lifted the white oak tint and kept the plaster hood. The bake shades the cabinet face and reveals separately. |
| CAM-11 | Fixed | Cane backs distinguish the oak dining chairs from Japandi's rail chairs and Coastal's ladder chairs. |
| CAM-12 | Fixed | Adjusted the white-oak albedo target and mapped the floor into each style's daylight bake. |
| CAM-13 | Fixed | Aimed the Hall view toward the art and runner inside the passage. |
| CAM-15 | Fixed | Added the bouclé lounge, cane chairs, plaster bells, organic stone table, potted olive trees, and terracotta accents. |
| CAM-16 | Fixed | Composed the Bath view across both fixtures, with separate portrait framing and a visibly wall-mounted rain head. |
| CAM-17 | Fixed | Added large original abstractions in olive, warm cream, and clay for the living, dining, hall, and primary walls. |
| CAM-19 | Fixed | California Modern has a potted olive on the covered deck. |
| CAM-20 | Already fixed | The garage has utility bins, a workbench, and concrete. The garage view faces the storage. |
| JAP-03 | Already fixed | The neutral room probe replaced the blue spill in polish-1. The style retains a deliberately muted olive accent. |
| JAP-04 | Already fixed | The floor already used a measured muted-oak albedo and independent board repeat. It now receives the style bake. |
| JAP-07 | Fixed | Added a ribbed paper floor lantern with a dark timber base and stem. |
| JAP-09 | Already fixed | Japandi already has Roman window shades. |
| JAP-11 | Already fixed | The bath mirror uses the room probe, with a neutral fallback during warm-up. |
| JAP-12 | Already fixed | Compact twin-bed bedding reduces the sham height. |
| JAP-16 | Already fixed | The living plant was moved behind the sofa, within the great-room view. |
| JAP-18 | Already fixed | The separate dining print sits left of the shade. The hearth has its own print and a taller mantel. |
| JAP-20 | Already fixed | The style uses smoked-ash cabinetry, a concrete worktop, paper lanterns, and Hiroshige prints. |
| MCM-06 | Deferred | The sculpting of the saddle-leather sofa's arms and loose back cushions needs its own furniture pass. |
| MCM-08 | Already fixed | Three opal peninsular fixtures and a dining globe distinguish this recipe from the paper lanterns. |
| MCM-14 | Already fixed | Walnut, warm travertine, and a bronze-green tile differentiate the kitchen. |
| MCM-15 | Already fixed | The shared window-treatment inventory covers the living room, kitchen, and bedrooms. |
| MCM-16 | Fixed | Added a taller tobacco-colored ceramic vessel with stems. |
| MCM-17 | Already fixed | Warm Minimal has a different lamp, dining chair, floor recipe, and clay abstract art. |
| MCM-20 | Already fixed | The garage's utility storage and workbench replaced the living-room shelving and upholstered bench. |
| COA-03 | Fixed | Neutralized the blue spill in the baked diffuse component while keeping the marble's textured surface. |
| COA-05 | Deferred | Coastal retains its fitted sofa scan. Reworking the upholstery and accent cushions requires additional scan and material calibration. |
| COA-07 | Already fixed | The shade uses woven material and the dining print moved away from its centerline. |
| COA-08 | Already fixed | Living, guest, primary, and kitchen treatments were staged in polish-1. |
| COA-09 | Fixed | Added recessed shaker fronts to the base run and raised the backsplash behind the open shelving. |
| COA-10 | Already fixed | The style applies zellige and wainscoting beneath the client's own paint overrides. |
| COA-11 | Already fixed | The primary bed has paired nightstands and a clear approach to the slider. The authored full-size, low profile fit preserves the slider clearance. |
| COA-14 | Already fixed | Compact bedding removes the oversized twin sham. |
| COA-15 | Fixed | Differentiated the living, primary, and guest rugs with separate fields and patterns. |
| COA-16 | Already fixed | The living artwork is above the hearth and the dining artwork has its own location. |
| COA-17 | Already fixed | Coastal uses procedural bleached-oak storage. The shared scan overrides retain wood texture when applicable. |
| COA-18 | Fixed | The living plant has a woven basket. Existing woven seating, shades, and garage bins carry the rest of the palette. |
| WMO-15 | Already fixed | Clay artwork is over the hearth, with sand limewash in the great room and tadelakt in the bath. |
| WMO-16 | Fixed | A larger branched vessel and a potted olive tree replace the smallest generic accessories. |
| WMO-17 | Already fixed | The garage uses lidded bins and a utility bench. |
| WMO-18 | Fixed | Warm Minimal uses a separate procedural deck lounge. |
| WMO-19 | Fixed | Authored portrait compositions for the great room and bath and checked them on a phone viewport. |
| LA-11 | Fixed | Authored living and guest bedroom compositions for portrait screens. Dining and the hearth remain visible from the oblique Dining camera. |
| LA-20 | Already fixed | The Build/Buy style path applies placement deltas to the target style's furniture recipes. |
| LA-22 | Deferred | Style requests now coalesce, prepare furniture and lighting in parallel, and keep the landscape light pool. Splitting and caching static furniture roots is still needed to set a device swap-time budget. |
| LA-23 | Deferred | Procedural California Modern prints reduce demand for scanned print textures. The shared print cache would still need eviction or atlas packing. |
| LA-24 | Already fixed | The Japanese woodblocks and Warm Minimal clay abstracts replaced the flagged prints. |
| LA-25 | Fixed | Added recipe separation and viewpoint checks for the bath and garage, plus validation of every style's atlases against the bake, desktop, and compact geometry paths. |
