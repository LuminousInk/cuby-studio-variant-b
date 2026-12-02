# Cowork handoff: Aspen model-home scroll site (2026-12-03)

**Goal:** a static, scroll-driven model-home page for the **Aspen** home, with deep finish and **furniture-style** customization. Visitors give us under 60 s: the first 10 s must wow.
**Hard targets:** build scroll <= 17 screens, <= 150 frames per device, <= 6 MB first paint, real 9:16 phone frames, scroll tied 1:1 to the finger.

## Rules (owner, hard)
- Free **72 h trial** only works in Claude chat/Cowork/ChatGPT, not Claude Code. First call `models_explore {unlim:true}`: generate only if `unlim.available:true`, pass `use_unlim:true`, and confirm the first job is billed to the trial. If it is not available, **stop and ask before spending credits** (balance 41-46; still 1.75 credits on GPT Image 2.6 2K, 3.5 on Nano Banana Pro, 6-8 s 720p clip 42-56). Trial ends **2026-12-05 22:51 UTC** and auto-bills Ultra: run `cancel_trial_auto_renewal` early (access stays).
- One job at a time, by hand (trial bans scripted batching). No Netlify deploy or public publishing until the owner says "deploy". No prices unless supplied. No LA Rebuild client data, real addresses or `private-assets` in any prompt, file or service; only the generic Aspen model and Higgsfield outputs. No secrets in files; the owner does all sign-ins. Be honest about what is unverified.

## Sequence
Laptop on a kitchen island → push-in to the floor plan on screen → laptop closes (wipe) → cleared Palisades-style bluff lot, **drone ~25 ft up** → helical piles → galvanized steel frame + rough-ins → **360 orbit with the Pacific visible** → resolves to the finished home at the front entrance (balcony/deck side if the spec file says so), **exterior style cycles every 6 s** (Farmhouse Modern default, Coastal Modern, Mid-Century Modern) → scroll = flythrough from the **second-story balcony door** into the **kitchen**: pick style, then Dark/Warm/Light palette, then per-item colours, then furniture sets → **living room**: room fills the left 2/3, wide sliding door with ocean on the right.
If `docs/model-home/aspen/STORYBOARD-V4-CORRECTIONS.md` exists in the repo, it **wins** on conflicts (e.g. whether the ocean shows in finished views).

## State
- Best asset so far: **E0 final exterior**, Higgsfield job `c842d59d-09a8-4a0e-9fe3-39edfbb8b60c` (use as media reference). Prompt that produced it (reuse its structure): "Ultra-realistic 16:9 architectural photograph from a drone about 25 feet above the ground, 24mm lens, looking down-slope at a finished two-level hillside house in Farmhouse Modern style: warm white board-and-batten, black-framed windows, standing-seam metal roof, a second-story balcony with a wide sliding glass door, on a graded coastal ridge lot in Pacific Palisades. Golden hour. The Pacific and coastline clearly visible left and beyond the house. Native coastal sage, olive trees, boulders, curved path to the entrance. No people, no text, no logos."
- Lessons from the local session: a plain farmhouse hero looked "boring"; two style variants were rejected as ugly. **Make the three styles bold and different (architecture detail, palette and light per style), not tint changes**, and edit variants from E0 with a locked camera.
- Repo `LuminousInk/cuby-studio-variant-b`, folder `higgs/` (toolkit, manifest, working scroll site with placeholders, layer compositor). The local Windows checkout has newer, untracked spec files, `site/modelhome/`, an orchestrator and clay captures of the real Aspen model: use them if you can read that folder; otherwise this page is enough.

## Method (Lynam guide, adapted)
**Reverse chain:** finished image first, then peel back one stage at a time, **always editing the image you just made**. If a stage jumps when scrubbed, redo it from the previous good frame; never patch forward.
Fixed suffix on every edit: "Edit this exact image. Same camera, lens, height, framing, lot, trees, neighbours, ocean, sky and light. Do not move the camera. Ultra-realistic photograph, real materials and proportions, nothing stylized. No people, no text, no logos. Change ONLY <x>."
Peel order: E0 finished → landscaping off → cladding off (fully wrapped, **every** wall) → bare steel frame with rough-ins and framed openings → helical piles and pile caps only (no tall slab) → cleared staked lot. Write a must-have list from the plan (windows, balcony slider, entrance) and check E0 against it; do not let the AI "upgrade" the design.
**Clips** (Seedance 2.5, `omni_reference`, `start_image`+`end_image`, 720p, 7-8 s, silent), one per adjacent pair, build stages with a **locked-off camera**: "Use the reference images as start and end frames. Locked-off static camera on a tripod. Construction timelapse: pieces self-assemble in build order, bottom to top, and lock into place. Nothing melts, morphs or flickers. Same lot, trees, sky. No people, no text, no cuts." Camera moves only for the 360 orbit (four quarter-orbits if one cannot loop), the entrance push-in and the balcony-door→kitchen flythrough. About 9 clips total.
**Phone:** outpaint the stills to 9:16 (not a crop), make separate phone and desktop frame sets (WebP/AVIF, preload first frames), scrub on a real phone.

## Interior and configurator
- Kitchen anchor in 3 styles, each in 3 palettes (Dark/Warm/Light) by "Change ONLY the palette" edits (9 stills). Living room likewise (left 2/3 room, right slider with ocean).
- **Per-item colours and furniture options as transparent overlays** (the reference site does this for countertops): one "Change ONLY X" edit per option from the style anchor, then `higgs/scripts/layers.py <base> <variant> <out> [mask]` diffs it into an RGBA overlay. Options: cabinets, countertops, island base, hardware, backsplash; sofa style, rug, coffee table, art, bed. Overlays apply on one base style; whole-room packs cover the other styles. Check every overlay visually over its base.
- Page UI: chips for style, palette, then item rows; stage labels with one line each; "Watch the build" autoplay; arrow keys/swipe to cycle.

## Order of work
1. Check trial availability (above). 2. Hero + peel chain + clips. 3. Style variants (bold). 4. Kitchen, living room, overlays. 5. Extract frames (ffmpeg), wire into the site (`higgs/site` or `site/modelhome`), test at 390×844 and 1440×900, scrub on a phone. 6. Private artifact preview; commit and push; ask before any deploy.
Report: credits spent vs balance, what drifted, what is unverified, links.
