# Build the Aspen scroll site

**Goal:** the best static scroll site for the real **Aspen** home. Wow in 10 s; a build film (<= 17 screens), then deep configuration: style, palette, per-item colours, furniture sets.
**Repo:** `cuby-studio-variant-b`, folder `docs/model-home/aspen/` (specs, `clay/` captures of the exact model, `STORYBOARD-V4-CORRECTIONS.md` wins on conflicts), `site/modelhome/` scaffold, `tools/model-home/frames/`. Fallback toolkit and a working placeholder site: `higgs/` in the GitHub repo.

## Start
Higgsfield connector: stills `gpt_image_2_6` 2K 16:9 (or `nano_banana_pro`); clips `seedance_2_5`, `omni_reference`, `start_image`+`end_image`, 720p, 8 s, silent. Run `models_explore {unlim:true}` and use `use_unlim:true` when available (the free trial works in Cowork, not Claude Code). Uploads: `media_upload`, PUT with header `If-None-Match: *`, `media_confirm`. One job at a time; make 2-3 candidates of anything important and pick the best.

## Decisions
- Generic Palisades-style bluff lot, drone ~25 ft up. Finished home and the 6 s style cycle are seen from the **balcony/deck side**; the **ocean shows only mid-orbit** and through the living-room slider.
- Aspen is fixed: one main level reading as the second story from downhill, deck over two lower suites, 4-car garage with solid doors, flat shed roofs, ADU turned 20 degrees. Never add floors, gables or windows. Steel frame on **helical piles**.
- Three bold styles with different light (`STYLE-DIRECTION-V2.md`): **Modern Farmhouse** (default, white/black/cedar, late sun), **Ink** (navy-black siding, brass, blue hour, glowing windows), **Desert Modern** (terracotta plaster, charred timber, corten, hard midday). Use drama: low angle, deck in the foreground, raking light. Pastel and plain variants looked bad.

## Stills (each edits the previous result, camera locked)
Tail on every edit: "Edit this exact image. Same camera, lens, height, framing, lot, trees, neighbours, sky and light. Do not move the camera. Ultra-realistic photograph, real materials and proportions. No people, no text, no logos. Change ONLY <x>."
1. **E0** finished hero (style A) from `clay/03-east-elevation.png` + `05-southeast-aerial.png`; check against a must-have list (deck, slider, lower suites, garage bays, ADU, cladding split). Then **E0-B, E0-C**: change only materials, light, landscape.
2. **Peel back from E0:** E1 bare graded dirt and gravel drive → E2 cladding off, fully wrapped (every wall) → E3 bare galvanized steel frame with framed openings, deck framing and rough-ins → E4 only helical piles, caps, rig, stakes → E5 cleared lot with string lines. Keep piles low; do not "upgrade" the design.
3. **Orbit:** E0→E3 at 0/90/180/270 degrees at 25 ft (ocean only on the uphill view); fall back to nearest azimuths with crossfades if they drift.
4. **Opener:** closed laptop on a quartz island, then open with Aspen's real plan on screen, then very close on the plan. The laptop-closing wipe is **code**.
5. **Interiors** from the clay anchors (`07-entry-foyer`, `08-great-room-kitchen`, `09-kitchen-island`, `10-lower-suite-bedroom`): balcony-door start frame; **kitchen** and **living room** (room on the left two thirds, wide slider with the Pacific on the right third), each in 3 styles x 3 palettes (Dark, Warm, Light). **Per-item colours** (cabinets, island, counters, backsplash, hardware, floor, walls): one "change ONLY X" edit each, turned into transparent overlays by diff or mask (`higgs/scripts/layers.py <base> <variant> <out> [mask]`). **Furniture sets** (4 per room) as full-frame variants of the clean room. 9:16 by outpaint, not crop.

## Clips (2-3 candidates each)
Build stages: "Locked-off static camera on a tripod, the camera does not move. Pieces self-assemble in real build order, bottom to top, and lock into place. Nothing floats, melts, morphs or flickers. Same lot, trees, sky. No people, no text, no cuts." Camera moves (orbit, flythrough): "One continuous smooth camera move, no cuts, no shaking. Footprint, window count and positions unchanged."
Order: laptop push-in; E5→E4; E4→E3; four quarter-orbits of E3; E3→E0 ending on the balcony side; balcony door→kitchen; kitchen→living room.

## Site
Static, no build step. Pinned canvas frame scrubber (~96 mobile / ~160 desktop WebP frames, separate 9:16 set, scroll 1:1 with the finger, blurred first frame instantly), "Watch the build" autoplay (~20 s), one line per stage, 6 s style cycle with 700 ms crossfade (chips pin a style), chooser chain style → palette → per-item colours → furniture set with stacked transparent overlays (crossfade < 150 ms), summary card (selections in the URL hash). First paint <= 6 MB, no layout shift, reduced-motion fallback, nothing scrolls sideways at 375 px. Scrub it on a real phone and fix any jump (redo that edit from the previous frame); check screenshots at 390x844 and 1440x900.

## Owner rules
Don't deploy or publish until the owner says "deploy". Keep the LA Rebuild client project, `private-assets` and `docs-private` out of every prompt, upload and file. No prices or invented reviews unless supplied. The trial ends 2026-12-05 22:51 UTC and auto-bills: ask the owner before cancelling it.
