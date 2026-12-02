# Higgsfield runbook: Aspen static studio

For the Claude session that gets plugged into Higgsfield. Everything else is already built; this is the sequence to "let it rip".
Goal: a scroll-scrubbed construction video of the **Aspen** home plus furnished stills in **3 styles × 6 rooms** you cycle through,
like the reference video (staked lot → frame → closed in → clad → final; then "Make it yours" with style chips).

## Hard rules
- **Only generic public Aspen material.** Never upload or mention LA Rebuild, any client, any real address or parcel, or anything from `live/private-assets`.
  Only files under `higgs/guides/aspen/` and Higgsfield outputs may be sent to Higgsfield. `higgs.mjs qa` greps for forbidden terms; run it before every session start.
- **Budget:** the owner has about **$50** of Higgsfield credits. Never buy credits, upgrade a plan, or enable auto-renew. Keep a **10 percent reserve**.
  Quote with the estimate tools before generating; stop and tell the owner if a quote is far above what `budget` predicted.
- Prices are not known in advance. Do **not** assume them: read them from the tools (step 2).
- Tool schemas are loaded on demand: before the first call of a Higgsfield tool, load it with ToolSearch (`select:mcp__Higgsfield__<name>`) and use only parameters it lists.
- Everything created is private. No Netlify deploy, no public sharing, no publishing (Higgsfield `publish_*` tools) unless the owner says so.

## 0. Preflight (2 minutes)
```bash
cd /home/user/cuby-src && git pull --ff-only
node higgs/scripts/higgs.mjs qa                 # must print "QA: ok"
node higgs/scripts/higgs.mjs status             # 32 assets, mostly pending
ls higgs/guides/aspen | head                    # reference stills from the Aspen model (made by the higgs-guides-1 task)
```
- Confirm the Higgsfield tools exist (`mcp__Higgsfield__balance`). If they do not, stop and ask the owner to reconnect the connector (claude.ai connector settings).
- If `higgs/guides/aspen/` is empty, use the fallback list in "Guides" below.

## 1. Pick the models
1. `models_explore` (type image): choose a photoreal image model that **accepts reference images** (needed to keep Aspen's architecture and camera). Prefer the one the quote shows as best value; write the choice into `higgs/budget.json` notes.
2. `models_explore` (type video): choose a model that supports **start frame + end frame** (first/last-frame) at 16:9, 5 s. If none does, use start-frame-only with a prompt describing the end state, and say so in the report.
3. Never use a paid add-on or "Extra Usage". Prefer free generations when the tool reports `free_gens_remaining` (use_free_gens=true), but never fall back to credits silently if the owner asked for free-only.

## 2. Budget
1. `balance` → note the credits.
2. `estimate_image_cost` for one still, `estimate_video_cost` for one 5 s clip with the chosen models.
3. ```bash
   node higgs/scripts/higgs.mjs budget --set-balance <credits> --set-image <credits per still> --set-video <credits per 5s clip>
   ```
   It prints which tiers fit. Tier 1 = 5 exterior stills + 4 exterior clips + 18 interior stills (27 assets). Tier 2 = 3 kitchen finish variants. Tier 3 = 2 interior flythrough clips.
   If tier 1 does not fit: drop **video** quality first (shorter or cheaper model), then cut `vid-ext-*` to two clips (stage 1→3, 3→5), then cut styles to two. Tell the owner what you cut.

## 3. Upload the guide images (once)
For every `REF:` that is a `higgs/guides/aspen/*.jpg` file: `media_upload` → `curl PUT` the file → `media_confirm` (the exact flow is in the Higgsfield server instructions). Keep the returned `media_id`s in `higgs/media-ids.json` (`{ "higgs/guides/aspen/ext-final.jpg": "<id>" }`) so a restart does not re-upload.

## 4. Generate, in dependency order
Loop:
```bash
node higgs/scripts/higgs.mjs next --tier 1 --limit 4        # prints ready assets: prompt, refs, output path
```
For each ready asset:
1. Call `generate_image` (stills) or `generate_video` (clips) with the printed prompt, 16:9, the guide `media_id` and, for variants/clips, the already generated asset (upload it with `media_upload` if the tool needs a media id; `media_import_url` also works with the job result URL).
2. `node higgs/scripts/higgs.mjs start <id> --job <jobId>`
3. `jobs_wait` (timeout ≤ 15 s per call, repeat). Several independent assets can be batched (`generate_image_batch`), then one `jobs_wait`.
4. **Look at every result** (download, then Read the image). Accept only if it passes the gate below.
5. `node higgs/scripts/higgs.mjs record <id> --url <result url> --job <jobId> --cost <credits> --model <name>` (downloads, converts to 1920 px WebP + thumbnail, marks done).
6. If it fails the gate: regenerate **once** with the note added to the prompt, then `fail <id> --note "..."` and continue. Never loop on one asset.

Order that the manifest enforces:
1. `ext-s5` (final exterior) is the anchor. Check it first against `guides/aspen/ext-final.jpg`: same house shape, roof lines, windows, slope, camera. If it drifts, fix the prompt template in `higgs/scripts/build-manifest.mjs`, rebuild the manifest, and retry before spending on anything else.
2. `ext-s1` … `ext-s4` (stages, each references `ext-s5`), then `vid-ext-1..4` (start = stage k, end = stage k+1).
3. `int-<room>-mountain-modern` (6 anchors), then the 12 `california-modern` / `modern-farmhouse` variants that reference their anchor.
4. **Tier 2 = independent layers** (like the reference site's countertops): each `lay-<room>-<axis>-<option>` is "same room, change ONLY <object>" from the anchor. `higgs.mjs record` then runs `layers.py`, which diffs it against the anchor and writes a transparent overlay to `higgs/assets/layers/`. The site stacks one overlay per axis, so any combination works (4 cabinets x 3 countertops from 7 stills). Axes: kitchen cabinets and countertops, great-room sofa and rug, primary bed, bath vanity, deck seating. Optional masks from our model (`higgs/guides/aspen/masks/<room>-<axis>.png`, white = object) clean up drift; check each overlay visually over the base. Overlays only apply on the default style (Mountain Modern); the other two styles are whole-room packs.
5. Tier 3 only if credits remain after the reserve.

### Gate for stills
- Architecture matches the guide: window count and positions, openings, ceiling height, view direction.
- Furniture belongs to the style (see `styles.json`), proportions and scale are believable, nothing floats, no extra windows/doors, no text, no warped hands or objects.
- Same camera across the three styles of a room (they will be flipped between): flip through them side by side before accepting.
### Gate for clips
- One continuous camera move, no cuts; the house keeps footprint and window count; construction progresses in a believable order; no morphing furniture or people.

## 5. Build the site
```bash
node higgs/scripts/higgs.mjs frames          # needs the 4 exterior clips; writes 160 desktop + 96 mobile frames
node higgs/scripts/build-site.mjs            # higgs/dist (real media where done, placeholders elsewhere)
node higgs/scripts/higgs.mjs qa
```
View it with Playwright at 1440×900 and 390×844 (script pattern in `higgs/README.md`); check scrub smoothness, captions per stage, every room × style, the kitchen finish row.
Then publish **privately** as an artifact (same mechanics as the studio: copy `higgs/dist` into the scratchpad, `python3 tools/artifactize.py <dir>`, Artifact publish) and give the owner the link. Commit `higgs/manifest.json` and `higgs/assets/images/*.webp` and push to GitHub (branch `main`).
Do **not** deploy to Netlify until the owner says so (the demo site could host it at `/aspen`).

## Guides (reference images from our own Aspen model)
`higgs/guides/aspen/` should hold `ext-final.jpg` plus `<station>-<style>.jpg` for 6 stations × 3 styles, 1920×1080. The `higgs-guides-1` Codex task makes them from the app.
Fallback if it did not finish: use `site/demo/public/studio/img/aspen*` stills and `tools/stills` Cycles renders as references for the exterior and great room/primary, and reuse one station reference for all three styles (the prompt already says to restyle only furniture/finishes).

## Report back
Credits spent vs balance, assets done/failed, what you cut, any style that drifted, the artifact link, the commit id.
