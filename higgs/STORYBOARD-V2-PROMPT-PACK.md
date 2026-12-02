# Storyboard v2: Palisades build film + interior configurator (prompt pack)

Run this in **claude.ai in the browser** with the Higgsfield connector (the free 72-hour trial only applies there; from Claude Code `models_explore unlim:true` returns `available:false`, so jobs would spend credits: 3.5 per 2K still, 56 per 8 s 720p clip, balance 50).
Run one job at a time, by hand (the trial's fair-use terms forbid scripted batching). Check "trial, not credits" on the first job. Cancel auto-renewal early.
Models (all unlim-capable): stills **Nano Banana Pro** (2K, 16:9), clips **Seedance 2.5** omni_reference mode with `start_image` and `end_image`, 720p, 8 s, `generate_audio:false`.
Method (from the Lynam build guide): make the **finished** frame first, then peel it back one stage at a time, always editing the previous image, so camera, lot and ocean stay locked.
Privacy: generic example lot on a coastal ridge, no real address or client. Only upload `higgs/guides/aspen/*` as references.

Shared tail for every still edit: "Same camera, same lens, same height, same framing. Same lot, same neighbours, same ocean, same sky and light. Do not move the camera. Ultra-realistic photograph, real-world materials and proportions. No people, no text, no logos, no watermarks."
Camera for exterior: drone-style, **about 25 ft (7.5 m) above ground**, 24 mm, looking down-slope toward the house with the Pacific horizon clearly visible beyond it, three-quarter front view.

## A. Exterior build stages (reverse peel)
1. **E0 final** (ref: guides/aspen/ext-final.jpg): "Ultra-realistic 16:9 photograph, finished two-level hillside house in Farmhouse Modern style (warm white board-and-batten, black windows, standing-seam roof, second-story balcony with sliding door), on a graded coastal-ridge lot in Pacific Palisades, California, golden hour, the Pacific Ocean and coastline clearly visible to the left of the house, native coastal sage and olive landscaping, curved path to the front entrance. Match the reference for massing, roof lines and window positions."
2. **E1 pre-landscape**: change ONLY landscaping: bare graded dirt, straw wattles, gravel drive; house stays finished.
3. **E2 dry-in/rough-in**: remove cladding and finishes; galvanized steel frame wrapped, windows installed, MEP rough-ins visible at open eaves and a utility trench; steel pallets on the lot.
4. **E3 steel frame**: remove wrap and roofing; bare galvanized light-gauge steel frame with open window openings, floor decking, visible duct and plumbing runs.
5. **E4 helical piles**: only steel helical piles with pile caps and a few grade beams, orange stakes, a compact pile-driver rig.
6. **E5 cleared lot**: bare graded lot, string lines, survey stakes, same ocean view.
7. **E6 opener**: (a) "Ultra-realistic photo of a closed laptop and an open laptop on a quartz kitchen island, warm morning light, ocean-view windows behind, the screen showing a architectural floor plan (attach plan image)"; (b) same scene, camera very close, the plan filling the frame.

## B. Exterior style variants at the front entrance (edit from E0 at the entrance view)
8. **X-farm** (default, from E0 entrance crop): Farmhouse Modern.
9. **X-coastal**: change ONLY exterior style to Coastal Modern: soft white-grey lap siding, natural cedar soffits, large glass, light-blue accents, white roof trim.
10. **X-mcm**: change ONLY exterior style to Mid-Century Modern: horizontal cedar siding with stacked stone accent, low-pitched roof, orange front door, clerestory windows.
Page behaviour: after the 360 pan stops at the front entrance, crossfade X-farm → X-coastal → X-mcm every 6 s.

## C. Clips (Seedance 2.5, 8 s, 720p, start_image/end_image, silent)
Prompt tail: "One continuous smooth camera move, no cuts, no shaking, no zoom pumping. Real-world physics, nothing floats or morphs; the house keeps its footprint, window count and positions. No people."
- **C1** laptop push-in: start E6a, end E6b, "slow dolly-in onto the screen".
- **C2** wipe: start E6b (plan on screen), end E5: "the laptop lid closes in a horizontal wipe and the view opens onto the cleared lot" (if the model cannot, do the wipe in CSS and use E6b → E5 as a still crossfade).
- **C3** E5 → E4 (piles screwed in), **C4** E4 → E3 (steel frame and rough-ins rise).
- **C5** 360 orbit: start E3 front, end E3 front after a full circle at constant altitude, ocean passing on each side. If the model cannot close the loop, make four 90-degree quarters from stills E3-N/E/S/W (edit from E3: "rotate the camera 90 degrees around the house" is unreliable; fall back to one orbit clip and a loop crossfade).
- **C6** E3 → E0 completion to the front entrance, then hold on X-farm.

## D. Interior (guides from our Aspen model as references: great, kitchen, plus new balcony-door view)
Interior base style words: see `higgs/styles.json`. The three styles are **Farmhouse Modern** (default), **Coastal Modern**, **Mid-Century Modern**.
11. **I-bal** start frame: "from the second-story balcony door looking into the house, soft ocean light behind the camera, the kitchen visible beyond".
12. **Kitchen x 3 styles** (anchor then restyle-only edits): Farmhouse Modern, Coastal Modern, Mid-Century Modern.
13. **Palettes per style** (dark, warm, light): restyle-only edits of each style anchor: "Change ONLY the palette to DARK / WARM / LIGHT: cabinets, walls, textiles, wood tones" (9 stills).
14. **Individual colour layers** on the kitchen (alpha overlays, see manifest tier 2 and `layers.py`): cabinets (warm white, navy, sage, rift oak, charcoal, clay), countertops (calacatta, soapstone, walnut), island base, hardware (brass, black, chrome), backsplash tile (zellige, white subway, stone). One edit per option, "Change ONLY X".
15. **Living room** composition: "camera low in the room: living room fills the left two thirds of the frame, a wide sliding balcony door on the right third with the Pacific Ocean beyond". Anchor + 2 style variants + dark/warm/light palettes; layer options for sofa style, rug, coffee table, art.
16. Clips: **C7** I-bal → kitchen (pan then settle), **C8** kitchen → living (glide, living on left, slider with ocean on right).

## Page flow
Laptop open on island → C1 push-in → C2 wipe → cleared lot → piles → frame and rough-ins (scrubbed frames) → 360 with ocean → stop at entrance, 6 s style cycle → scroll: balcony door → kitchen: choose style, choose palette, then per-item colours (layers) → scroll: living room (left 2/3 living, right 1/3 balcony slider and ocean) with the same pickers.
