# Cowork brief: the Aspen model-home scroll site (build film + configurator)

**Goal:** the most stunning model-home page possible. A scroll/auto-played film of the real **Aspen** going up on a Palisades/Malibu bluff lot, then a configurator for **style, palette, per-item colors and furniture**. Visitors stay under 60 s: first 10 s must wow.
Repo (local): `%USERPROFILE%OneDrive\Desktop\Cuby Studio Workspace\cuby-studio-variant-b`, folder `docs/model-home/aspen/`.
**Read in this order:** this file -> `PROMPT-BIBLE.md` (all generation prompt text, camera/keyframe plan, QA) -> `STYLE-DIRECTION-V2.md` (style content) -> `STORYBOARD-V4-CORRECTIONS.md`.

## 0. What is the visual truth (read carefully)
**The REAL Aspen model is the only visual source.** Its renders are in `clay/` and `clay/orbit/` (8 orbit stills at 25 ft, interior anchors, lot shot) and `clay/tour/` (144 orbit frames, 120 flythrough frames, `tour-orbit.mp4`, `tour-fly.mp4`, `tour-manifest.json`). Image-edit from these; feed the mp4s to Seedance as `video_references` (camera path + exact geometry). Real-model azimuths: 0 = street/west (sea beyond the roofline), 90 = north, **180 = deck/east walk-out side (inland, no sea)**, 270 = south. The 3D model itself is exported as GLB in `export/` (`aspen-house.glb`, `aspen-house-furnished.glb`, `aspen-with-site.glb`; metres, +Y up).
`preview/lowpoly.html` is a **timing and UX sketch only**: blocks, flat colors, wrong proportions. **Do not copy its look, geometry, colors or camera positions.** Take only: the stage order and timings, bottom-right copy, the autoplay behaviour and the interaction model (`preview/path.json`).

## 1. Timeline (progress p 0..1)
| p | Beat | Bottom-right copy (owner-supplied claims, use as written) |
|---|---|---|
| intro | **MacBook on the kitchen island** pushes into the Aspen plan on screen (real plan composited in code); laptop closes in a code wipe to the lot | (none) |
| 0-.05 | Cleared, staked bluff lot, drone ~25 ft (K0) | CLEARED + STAKED / A Palisades-style bluff lot, graded and ready. |
| .05-.14 | Helical piles screw in (K1) | HELICAL STEEL PILES / Screwed into the earth: no concrete pour, minimal digging. |
| .14-.34 | Galvanized steel frame assembles (K2, K3) | **ALL-STEEL FRAME / Non-combustible structure from the very first beam.** |
| .30-.37 | Rough-ins (K4, **halfway through the orbit, Pacific big behind the roofline**) | ROUGH-INS / Power, plumbing and HVAC routed through the frame. |
| .34-.42 | Insulated wrap panels close it in (K5) | WEATHER-TIGHT FAST / Insulated panels close the house in within days. |
| .42-.50 | Cladding, roofing, deck (K6) | YOUR STYLE GOES ON / Cladding, roofing and deck, in the look you choose. |
| .50-.54 | Glazing and doors (K7) | GLASS + DOORS / Wide sliders open the great room to the deck. |
| .54-.62 | **Solar panels go on last, on every roof** (K7 -> K8) | SOLAR ON EVERY ROOF / The last thing to go on, and the first to pay you back. |
| .62-.76 | Finished from the **deck side**; **style cycles every 6 s** (A, B, C; 700 ms crossfade; chips pin one) | **BUILT IN 30-60 DAYS** / From first pile to front door. Pick your style. |
| .76-1 | Flythrough from the balcony door into the **kitchen**, then the **living room** | MAKE IT YOURS / Style, palette, finishes and furniture, room by room. |
The camera **orbits at ~25 ft while the house is built** (azimuth 180 -> 225 -> 270 -> 315 -> 0 -> 45 -> 90 -> 135 -> 180). Keyframe-to-p table and how clips map are in `PROMPT-BIBLE.md` section 0. The **Pacific is visible only mid-orbit** (K2-K6), never in finished exteriors. Interior: living room fills the **left two thirds**, wide slider (with ocean) the right third. Copy: Chakra Petch, bottom-right, headline 700 caps + one line 500; fades 450 ms per stage change.

## 2. Behaviour (verified in the preview)
- **Autoplay starts by itself 3 s after load.** Any user input (scroll, drag, key, slider, chip) stops it. **After 3 s with no input it resumes from the current position** (restarts from 0 if it had finished). Play/Pause overrides both. Pacing: build+orbit 26 s, deck-side hold 14 s (two style changes), flythrough 14 s.
- Scroll maps 1:1 to progress (no easing on input); the render loop lerps toward the target frame. Slider mirrors p.
- **Typography: Chakra Petch for ALL text** (self-host latin woff2 weights 400/500/600/700, ~10 KB each, `font-display: swap`, preload; from `@fontsource/chakra-petch`). Mono labels: same family, wider tracking (0.14-0.22em, uppercase).
- Colors: near-black UI (#0e0f11), warm accent (#e08a3a), glass panels (blur 10px, 1px rgba border).

## 3. Smooth, fast, correct (engineering rules)
Static, no build step, vanilla ES modules. One pinned `<canvas>`; frames as WebP (q70-75), **decode off the main thread** with `createImageBitmap`, drawn with `drawImage` in a single `requestAnimationFrame` loop; preload in priority order (first 12 frames, then every 4th, then the rest); ~96 frames mobile (720 px wide) / ~160 desktop (1280 px), **separate real 9:16 phone sets** (outpaint, not crop). Blurred first frame instantly; never a blank state. Passive listeners, no layout reads in the loop, `dvh` units, `touch-action`, `will-change` only on the copy box. Autoplay/idle state machine on a timer (not rAF). Budgets: <= 6 MB first paint, LCP < 1.5 s on mid-range mobile, 60 fps scrub, no layout shift, build scroll <= 17 screens, reduced-motion = stacked stills with crossfades, no horizontal scroll at 375 px, keyboard operable. Test 390x844 and 1440x900 and scrub on a real phone.
**Laptop opener in code:** do not let a model draw the plan on the laptop screen. Composite the real plan (`source/A10x-p01.png`) onto the screen with a 4-corner homography (CSS `matrix3d`) and run the laptop-close as a mask wipe into the lot frame (details in `PROMPT-BIBLE.md` section 6).

## 4. The house is fixed (Aspen, exactly) + solar
Main level reads as "second story" from downhill; ~1,181 SF deck over two lower suites; 4-car garage with solid doors; flat roofs at different heights; ADU turned 20 degrees; dark insulated metal panel + cedar-look cladding (styles re-skin these); steel frame on helical piles (no slab). Never add floors, gables or windows. **Flush-mounted black solar panels on every roof in all finished shots (all three styles); none until the solar stage.** Anchors: `clay/orbit/orbit-az000..315.png`, `int-balcony-door`, `int-kitchen-hero`, `int-living-hero`, `int-kitchen-island-laptop-position`, `lot-wide-25ft`; drawings `source/A10x-p01..p05.png`; known model-vs-drawing gaps in `E01-REPORT.md` and `ORBIT-REPORT.md` (garage-door glazing strips, an extra lawn stair off the deck, straight sofa vs sectional): override them in prompts (the bible's [LOCK] does). Do **not** reuse Higgsfield job `c842d59d` (invented house, ocean in the finished view).

## 5. The three styles (detail in `STYLE-DIRECTION-V2.md`; exterior prompt blocks in `PROMPT-BIBLE.md` section 3)
- **A Modern Farmhouse (default):** bright white board-and-batten, black steel, cedar soffits/door, olive trees and gravel; **late-afternoon golden sun**. Shaker kitchen, reclaimed wood, slipcovered linen sofa, jute rug, black iron lighting.
- **B Coastal Modern:** cream/sand stucco + blonde vertical wood, light-gray metal roof, black glass doors, Mexican fan palms and grasses, white gravel; **just-after-sunset cream-gold glow**. Light-oak kitchen, sea-glass tile, rattan, seagrass rug, white slipcovered sofa.
- **C Mid-Century Modern:** charcoal-painted brick, warm cedar slab, black multi-lite glass, white concrete terraces, orange door; **blue hour with every window glowing**. Walnut kitchen, terrazzo, tapered-leg sofa, **Eames Lounge Chair and Ottoman** beside the slider, tulip table, sunburst details.
Furniture is chosen **per item across styles**; the three sets are defaults.

## 6. Generating (Higgsfield) and the realism bar
- Models (verified): stills `gpt_image_2_6` 2K 16:9 (faithful when editing from anchors), alt `nano_banana_pro`. Clips `seedance_2_5`, `omni_reference`, `start_image`+`end_image`, 720p, 8 s, `generate_audio:false`. Upload: `media_upload`, PUT with `curl.exe` + header `If-None-Match: *`, `media_confirm`.
- **Trial/credits:** call `models_explore {unlim:true}` first; proceed only if `unlim.available:true`, pass `use_unlim:true`, confirm the first job bills to the trial. **No credit spend.** Trial ends 2026-12-05 22:51 UTC and auto-bills Ultra: cancel auto-renewal early.
- **All prompts come from `PROMPT-BIBLE.md`, pasted verbatim:** a stack of Realism + Palisades/Malibu site + camera + construction state + style + (solar) + architecture lock + negatives, plus the QA checklist, AI-tell list, retry recipes, laptop opener, clip prompts, interior locks, furniture sets and file naming. **Ultra-realism is the bar:** physically true light and materials, native chaparral/coastal-sage planting, Zone-0 gravel around the walls, marine-layer haze, correct steel-construction detail; reject anything that looks CGI, Floridian or off-model.
- Order: E0/K8 hero (3 candidates) -> style variants B, C -> keyframes K0-K7 (each: its clay anchor + E0 for materials + the previous keyframe) -> clips C01-C08 with the tour mp4 as motion reference -> opener -> interiors (balcony door, kitchen, living; 3 styles x 3 palettes) -> furniture sets and per-item overlays -> 9:16 versions. One image job and one video job at a time is fine; keep going while the trial lasts.

## 7. Rules (the owner's)
No credits spend. No deploy or public publishing until the owner says "deploy". Nothing from the private client project, `private-assets` or `docs-private` in any prompt, upload or file. No secrets in files.
