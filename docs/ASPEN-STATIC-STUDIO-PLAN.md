# Aspen static studio: plan

Owner direction (2026-12-02): the real-time 3D studio is "somewhat" satisfying. The target is the look of the reference video: a **scroll-scrubbed
photoreal construction film** of the home plus **static, cyclable furnished stills** (furniture and finish styles), built from Higgsfield media.
Use the **Aspen** plan (generic, public). The Pacific Palisades / LA Rebuild model home is a later phase and stays out of any external service until the owner clears it.

## What exists now (built overnight, runs on placeholders)
| Piece | Where | State |
| --- | --- | --- |
| 32-asset production manifest (prompts, refs, deps, tiers) | `higgs/manifest.json`, generated from `higgs/styles.json` | done, QA clean |
| Production CLI (next/record/frames/budget/qa) | `higgs/scripts/higgs.mjs` | done |
| Static site: scroll-scrub hero + room/style cycler + kitchen finishes | `higgs/site/` → `higgs/dist` | done, tested at 1440×900 and 390×844 |
| Placeholder media so everything works today | `higgs/scripts/placeholders.py` | done |
| Reference stills from our Aspen model (needed by Higgsfield) | `higgs-guides-1` Codex task → `higgs/guides/aspen/` | **running overnight** |
| Procedure for the Higgsfield session | `higgs/RUNBOOK.md` | done |
| Private preview with placeholders | https://claude.ai/artifact/VFBVYSupCxKhqH8ym6ZvZP | published |

## The product (what the visitor gets)
1. **Hero (700 vh of scroll):** staked lot → steel frame → closed in → clad → final touches. Five captions, progress bar, canvas frame scrub
   (160 desktop / 96 mobile WebP frames), instant first paint, progressive load.
2. **Make it yours:** six rooms (great room, kitchen, primary suite, primary bath, office, deck) × three styles (Mountain Modern, California Modern,
   Modern Farmhouse). Chips, arrows, ←/→, swipe, "Cycle styles". The kitchen has an extra row of cabinet finishes (navy, ivory, oak).
3. **Outro:** call to action (wired later to the estimate form).

## Configurator model (matches the Blueprint reference, plus furniture)
Reference: blueprint-360-demo.vercel.app. Its kitchen uses a full image per cabinet choice and a transparent full-frame overlay per countertop choice, so axes combine freely. We do the same and add **furniture styles as axes**:
- whole-room style packs (3 styles x 6 rooms, tier 1) for coherent looks;
- independent layers on the base style (tier 2, 23 stills): kitchen cabinets (4) and countertops (3), sofa style (3), rug (3), bed (3), bath vanity (4), deck seating (3).
Later (not built): ballpark price per selection with a summary panel and estimate form, as in the reference.

## Why this structure is cheap enough for about $50
- Interiors are **stills, one anchor per room, then restyle-only edits** ("same room, same camera, change only furniture and finishes"). Stills are the cheap unit.
- Only **four 5-second clips** carry the construction story (stage k → stage k+1 with first/last frame). Scrubbing makes 20 s feel long.
- **Tiers** (the CLI prices them live and tells you what fits): tier 1 = 5 exterior stills + 4 clips + 18 interior stills; tier 2 = 3 kitchen finish stills;
  tier 3 = 2 interior flythrough clips. If credits run short the cut order is: tier 3, then clips 2 and 3 become one clip, then drop one style.
- Per-axis variants (finishes) are made **one change at a time** from the anchor, never as a combinatorial grid.

## Subscriptions and credits: what is used for what
| Resource | Use | Notes |
| --- | --- | --- |
| Higgsfield ($50 credits) | all final stills and the four exterior clips | quote every job first (`estimate_*`, `balance`); keep a 10 percent reserve; never buy more |
| ChatGPT $125/mo (Codex) | all code and tooling: guide renders, site polish, QA, test scripts, the next phase (plan optimisation). Already wired into the night runner. | **To verify in the local setup:** whether Codex or the ChatGPT image tool can generate the 18 interior stills inside the subscription. If yes, send interiors there and keep Higgsfield credits for video. Not assumed here. |
| OpenCode subscription | bulk text and code work in parallel (prompt-writing, copy, checks) | Standing rule until you change it: free models only, no Extra Usage. Tell me if the subscription replaces that rule. |
| AWS $200 credits, "Ergo" model | possible extra image/video generation | **Could not verify:** I found nothing about a model called "Ergo". Send the announcement link. Bedrock does have image and video models (Nova family) that credits can cover. Setup also needs your AWS profile name and the browser login (`aws login`) on your side. |

## Timeline for the next ~16 hours
- **Now to +2 h:** Codex renders the 19 guide stills (`higgs-guides-1`); gate-checked and merged by the night runner; hourly heartbeats keep the container alive.
- **+2 to +14 h (overnight, no spend):** polish pass on the site (Codex), review of the guide contact sheet by Gemini and me; fix any weak camera.
- **Hour 16, you plug me into Higgsfield:** follow `higgs/RUNBOOK.md`: balance and quotes → upload guides → anchor still `ext-s5` first (calibrate prompts) → stages → clips →
  interior anchors → style variants → frames → build → private artifact preview → commit and push. Expect 2 to 4 hours of wall time (queue waits dominate).

## Risks and how the plan handles them
- **Architectural drift** (AI adds windows, moves openings): every shot has a reference image of our own geometry and a "match exactly" instruction; the anchor is checked first; variants reference the anchor; each result is looked at before it is accepted (gate in the runbook); one retry per asset.
- **Video morphing:** short clips, first/last frame, one slow camera move, "nothing floats or morphs"; reject and cut a clip rather than shipping a bad one.
- **Credits:** quoted before spending, tiered, reserve, one retry per asset.
- **Container restarts** (hourly): everything is in git; `media-ids.json`, `manifest.json` statuses and `budget.json` survive; push after every batch.
- **Truthfulness:** these are AI concept renderings; the site says so. No made-up claims, stats or reviews.
- **Privacy:** Aspen only; `higgs.mjs qa` blocks forbidden terms; only `higgs/guides/aspen/*` is ever uploaded.

## Phase 2 (after Aspen works): the best floor plan for a Pacific Palisades model home
Not started; the order matters, so it waits for your go-ahead and the privacy decision above.
1. **Brief and constraints:** the Cuby LA Rebuild program house spec (the PDF you attached earlier), steel-frame module and structural grid, fire-hardening requirements for the Palisades (confirm every code item with the architect and the city: ember-resistant roof and vents, noncombustible exterior, defensible-space zones, coastal/hillside conditions), insurance-format estimate needs.
2. **Candidate generation:** parametric plan generator in the existing `.arch` plan-as-code and layout solver; 3 to 5 candidates for the same footprint and module.
3. **Scoring rubric** (judge panel of Codex, OpenCode and Gemini plus your picks): circulation and adjacencies, daylight and views, privacy, storage, structural and MEP regularity, egress and accessibility, furniture fit (reuse `tools/qa/interior-validate.mjs` and the empty-view detector), cost and buildability.
4. **Freeze one plan**, render the same pipeline (guides → Higgsfield → static studio) with generic location only, then re-introduce client specifics privately and locally.
5. **Decision needed from you:** may the program-house plan (not the client's lot or identity) be used as a reference for Higgsfield? Default: no.

## Open questions for you
1. Aspen styles: keep the three (Mountain Modern, California Modern, Modern Farmhouse)?
2. OpenCode: does the subscription lift the "free models only" rule?
3. AWS: link to the "Ergo" announcement and your profile name (`cuby`?).
4. If credits are short, cut order: videos first (my default) or styles first?
5. Where should the finished static studio live: `/aspen` on the demo site (needs your go-ahead to deploy), or only as a private artifact?
