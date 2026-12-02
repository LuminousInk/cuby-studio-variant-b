# Handoff to Claude Cowork: Palisades build film + kitchen/living configurator

You have the Higgsfield connector. Use the **free 72-hour trial** (`use_unlim: true`; it works in Cowork, not in Claude Code). Run jobs **one at a time, by hand** (trial fair-use bans scripted batching). Check the first job is billed to the trial, not credits.
Models: stills **nano_banana_pro** 2K 16:9. Clips **seedance_2_5**, mode `omni_reference`, `start_image` + `end_image`, 720p, 8 s, `generate_audio:false`.
Method: peel back from the finished image one stage at a time, **always editing the previous result** so camera, lot and ocean stay locked.
Privacy: generic example lot, no real address or client. Never upload private files.

## Done
**E0 final exterior** exists: Higgsfield job `c842d59d-09a8-4a0e-9fe3-39edfbb8b60c` (use it as the media reference, role `image_references`). Farmhouse Modern, two-level, second-story balcony with slider, Pacific visible left, drone ~25 ft up, golden hour. Balance was 46.5 credits (not needed on the trial).

## Shared tail for every still edit
"Same camera, same lens, same height, same framing. Same lot, same neighbours, same ocean, same sky and light. Do not move the camera. Ultra-realistic photograph, real-world materials and proportions. No people, no text, no logos, no watermarks."

## 1. Build stages (each edits the one before)
- **E1** from E0: change ONLY landscaping: bare graded dirt, straw wattles, gravel drive; house stays finished.
- **E2** from E1: dry-in and rough-in: remove cladding; galvanized steel frame wrapped, windows in, MEP rough-ins visible, steel pallets on the lot.
- **E3** from E2: bare galvanized light-gauge steel frame, open openings, floor decking, duct and plumbing runs.
- **E4** from E3: only helical piles with caps, a few grade beams, orange stakes, a small pile rig.
- **E5** from E4: bare graded lot, string lines and survey stakes.
- **Opener** (new): closed laptop on a quartz kitchen island, then the open laptop with a floor plan on screen, ocean-view windows behind, warm morning light. Second image: same, camera very close, plan filling the frame.

## 2. Front-entrance style variants (edit from E0, entrance view)
Farmhouse Modern (E0), **Coastal Modern** (soft white-grey lap siding, cedar soffits, large glass, light-blue accents), **Mid-Century Modern** (horizontal cedar with stacked stone, low roof, orange door, clerestory windows). Change ONLY the exterior style.

## 3. Clips (seedance_2_5, 8 s, start + end image, silent)
Tail: "One continuous smooth camera move, no cuts, no shaking. Nothing floats or morphs; footprint, window count and positions unchanged. No people."
laptop push-in (opener 1 → 2), wipe (plan → E5, or do the wipe in CSS), E5→E4, E4→E3, a 360 orbit of E3 at constant altitude (if it cannot loop, orbit in two 180 degree halves), E3→E0 finishing at the front entrance.

## 4. Interior (kitchen, then living room)
- Start frame: from the second-story balcony door looking into the house toward the kitchen.
- **Kitchen** in 3 styles (Farmhouse Modern default, Coastal Modern, Mid-Century Modern), then for each style 3 palettes (dark, warm, light) as "Change ONLY the palette" edits.
- **Individual colours** as one "Change ONLY X" edit per option on the default kitchen (they become transparent overlays): cabinets, countertops, island base, hardware, backsplash.
- **Living room**: living space fills the left two thirds, a wide sliding balcony door on the right third with the Pacific beyond; same 3 styles and palettes; options for sofa, rug, coffee table, art.
- Clips: balcony door → kitchen (pan, then settle), kitchen → living room.

## 5. Page flow (to build afterwards)
Laptop → push-in → wipe → cleared lot → piles → frame and rough-ins (scrubbed frames) → 360 with ocean → stop at the entrance, crossfade the three styles every 6 s → scroll: balcony door → kitchen (pick style, palette, then per-item colours) → living room with the same pickers.
Build: static site with a canvas frame-scrub hero (extract frames with ffmpeg: ~160 desktop, ~96 mobile WebP) and chip pickers; overlays stacked as transparent images. A working version of this site, plus all scripts, is in the private GitHub repo `LuminousInk/cuby-studio-variant-b` under `higgs/` (`higgs/README.md`), if you have repo access; otherwise build it fresh from this page.

## Tips from the Lynam build guide (use these)
- **Prompt skeleton that works:** "Edit this exact image. Same camera, lens, height, framing, lot, trees, neighbours, sky and light. Do not move the camera. Ultra-realistic photograph, real-world materials and proportions, nothing stylized. No people, no text, no logos. Change ONLY <x>." Keep the rest of the image 100% unchanged.
- **Builder-accuracy checks** (they will notice): wrap **every** wall before siding (no half-wrapped walls), foundation low and realistic, believable build order, bare frame has framed openings. For our steel version: frame is galvanized light-gauge steel, piles come before the frame.
- **Must-have list first:** before editing from the anchor, list what the plan needs (windows, balcony slider, entrance, garage if any) and check E0 against it. Keep it *the plan's* house: do not let the AI "upgrade" the design on the way back.
- **If a stage jumps or drifts**, redo that edit from the stage before; never patch forward.
- **Clips:** one prompt for every stage clip, swap only start/end frames. For build-stage clips use a **locked-off static camera** ("the camera does not move at all"), "pieces self-assemble in real build order, bottom to top, and lock into place; nothing melts, morphs or flickers; same lot, trees and sky throughout; no people, no text, no cuts". Use the moving-camera prompt only for the orbit, balcony flythrough and push-ins. End the exterior with a slow push-in to the front entrance.
- **Phone versions:** do not crop the desktop frames. Make real 9:16 sets (outpaint the 16:9 stills to 9:16, then clips from those), compress frames (WebP/AVIF, under ~150 frames on mobile), preload the first frames, and tie scroll 1:1 to the finger with no easing. Add a "Watch the build" autoplay button and a stage label with one line of copy per step.
- **Opener idea:** show the plan first (blueprint on blue paper on a workbench), then lift into the lot. Ours is the laptop-on-the-island version of the same idea.
- **Before sending it to anyone:** scrub it on a phone; no invented reviews, awards or stats; quote form fields: name, phone, lot address, timeline, budget.
- **Models they used** (ours differ): Nano Banana Pro for stills (edit chain), MiniMax H3 for start-to-end clips; we use Seedance 2.5 because it is covered by the trial.

## Rules
No Netlify deploy or public publishing without the owner's say-so. Do not renew or upgrade the Higgsfield plan (cancel auto-renewal early). Report anything that drifted (extra windows, moved openings).
