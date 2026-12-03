# STORYBOARD V3: the owner's sequence (authoritative; supersedes the stage list in PLAN-ASPEN.md)

Home: the existing **Aspen** design, built exactly as drawn. Setting: an **example Palisades-style coastal bluff lot** (generic, not a real client lot, no address), with the **Pacific visible** in every exterior shot. Reference for pacing and configuration: blueprint-360-demo, but our build is about **17 screens or fewer** and the configuration goes much further (furniture styles + materials + per-item colors). Visitors give us under 60 seconds: the first 10 seconds must be striking and interactive.

Camera for the build: a drone about **25 ft above grade** (the reference is about 8 ft), looking slightly down so the lot, the house and the coast all read.

## ACT 1: the build (pinned scroll section)
| # | Beat | Source asset | Notes |
|---|---|---|---|
| 1.1 | **Laptop on the kitchen island**, camera slowly **zooms into the screen showing the house design plans** | still K0 (kitchen island + open laptop) -> clip V1 push-in to the screen | the plans on screen must be the real Aspen plan; ocean glimpse through the window |
| 1.2 | **The laptop closes in a wipe** that **opens onto the cleared lot** | still L1 (laptop half closed) -> code-driven wipe (canvas/CSS mask) -> still LOT0 | wipe done in the browser, not generated; the lot: graded, staked bluff lot, 25 ft drone view, ocean beyond |
| 1.3 | **Helical piles go in** | clip V2: LOT0 -> PILES (screw piles, a torque drive rig, pile caps on the sloped site) | steel helical piles are the foundation system; no concrete slab pour |
| 1.4 | **Metal frame and rough-ins** | clip V3: PILES -> FRAME (steel frame, then conduit, ducts, plumbing visible), as in the demo | keep geometry of Aspen's roof planes and deck |
| 1.5 | **Full 360 pan** around the framed house at 25 ft, coast visible | 4 quarter-orbit clips V4a-d between 5 stills at azimuths 0/90/180/270/360 | ends facing the front entrance |
| 1.6 | **Pause at the front entrance.** Frame becomes the finished home, default **Farmhouse Modern** | clip V5: FRAME(front) -> EXT-FARM | the scrubber holds here |
| 1.7 | **Style cycle every 6 seconds**: Farmhouse Modern -> Coastal Modern -> Mid-Century Modern (loop) | stills EXT-FARM, EXT-COAST, EXT-MCM, same camera | crossfade 700 ms; tapping a chip pins a style and stops the cycle; the choice carries into Act 2 |

## ACT 2: interior flythrough (scrolling down from the entrance pause)
| # | Beat | Source | Notes |
|---|---|---|---|
| 2.1 | Flythrough **starting at the second-story balcony door** (Aspen's main-level deck slider, which is the upper level seen from the downhill side), brief pan, **lands on the kitchen** | clip F1: BAL-DOOR -> KIT-HERO | |
| 2.2 | **Choose the style first** (the 3 from the cycle) | 3 kitchen base looks | |
| 2.3 | **Then the palette: Dark / Warm / Light** | 3 palettes x 3 styles = 9 kitchen stills | |
| 2.4 | **Then customize individual colors and finishes**: cabinets, island, countertops, backsplash, flooring, hardware, wall color | surface ID masks (from the Aspen model) + tint/overlay layers | each item has its own swatch row |
| 2.5 | **Furniture styles** (the owner wants much more here): 4 curated sets per room (sofa/chairs/tables/stools/rugs/lighting) | full-frame furniture variants of the clean room | independent from the design style |

## ACT 3: living room
- Composition: **living room occupies the left two thirds of the frame; the wide balcony sliding door is on the right third with the ocean view.**
- Same chooser chain: style (3) -> palette (3) -> per-item colors -> furniture style (4).
- More rooms (primary suite, lower suite, deck/backyard chips) come after this phase and are not in scope now.

## Production constraints (from the owner's Higgsfield 3-day trial summary)
- Trial works from **claude.ai in a browser via the Higgsfield MCP connector**; Claude Desktop/Claude Code can **charge credits instead of using the trial**. **Manual human use only**: no scripting or automated batching of Higgsfield. So generation runs as a **human-operated paste-in pack** in claude.ai, not from our orchestrator.
- Limits: 1 generation at a time per format (one image job and one video job can run in parallel), queue waits can exceed an hour for video at peak, **video up to 720p (Seedance) and about 7-8 s per clip**, **images up to 2K**. Models available: Seedance 2.5/2.0, Kling 3.0 (to 1080p), Wan 2.7; Nano Banana Pro, GPT Image 2.x, Seedream 5.0 Pro, Soul 2.0.
- Auto-renewal risk: the trial bills the Ultra plan unless canceled within 72 h: **owner must set a reminder or cancel early** (access continues).
- Pipeline rule (from the lynamupmedia method, VERIFIED on its page): create the **finished hero first**, then **peel back one stage at a time, always editing the image just made** (never regenerate from scratch) with a fixed "same camera, lens, height, lot, trees, sky, light" suffix; clips use start frame + end frame, static or single planned camera move, "nothing melts or morphs".

## Asset list (generation order)
Image track: EXT-FARM (hero, from the clay anchor) -> EXT-COAST, EXT-MCM -> FRAME-front -> FRAME az90/180/270 -> PILES -> LOT0 -> L1, K0 -> BAL-DOOR, KIT-HERO base looks (9) and furniture variants (4) -> LIV-HERO base looks (9) and furniture variants (4).
Video track (parallel): V1, V2, V3, V4a-d, V5, F1 (about 9 clips, 7-8 s each, 2-3 candidates each).
Compositing (ours, no generation): wipe, style cycle, per-item color tinting through masks, price-free selection sheet.

## Honest risks
- 360 orbit consistency across 4 clips is the hardest item; fallback is 8 still azimuths with soft crossfades.
- Generated interiors must not alter Aspen's architecture; every image is checked against the clay anchor.
- Mask-based color changes may look flat on generated images; fallback is pre-rendered color variants per hero swatch.
