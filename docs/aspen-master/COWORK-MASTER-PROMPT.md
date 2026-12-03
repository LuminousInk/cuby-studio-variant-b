# MASTER PROMPT for Claude Cowork: finish the Aspen build film (Blender master, then Higgsfield video)

Read all of this before you act. Work autonomously inside the rules. Stop only at the gates in section 6 and the decisions in section 5 that the owner must rule on.

## 1. Mission
A professional architectural build film of the existing Aspen home on a Palisades-style bluff lot, 26 seconds, one continuous camera orbit at 25 ft. While it orbits, the house is built: helical piles, steel frame, rough-ins, insulated wrap, cladding, glazing, and solar panels last. It ends on the deck side, finished. Step 1 is a Blender Cycles master built from the real Aspen geometry. Step 2 is a Higgsfield video pass on that master, only after step 1 passes gate G5. Target: a result a client would accept. Never call it "perfect" or "UE5 quality" without the gate numbers.

## 2. State (verify it; do not trust this section)
- Repo: https://github.com/LuminousInk/cuby-studio-variant-b, branch `aspen-master-local`. Never push to `main`. Clone to `%USERPROFILE%\work\cuby-aspen-master` (outside OneDrive). Start from the head of the branch (`git log -1`). Do not rely on a hard-coded hash. The branch carries Codex's pass 1 draft as commit "Aspen master: accept Codex draft" (unreviewed for gates).
- In the repo: render harness (`tools/aspen-master/`: render.mjs with `--gpu`, gl-check.mjs, camera.mjs, cam_path.mjs, scene.mjs), Blender still harness (`tools/aspen-master/blender/still.py`), quality plan (`docs/aspen-master/QUALITY-PLAN.md`), specs (`docs/model-home/aspen/`), `TIMING.md`, `CONFLICTS.md`, briefs in `tools/agents/aspen-master-*.md`.
- Not in git (too large, local only): exported models in `%USERPROFILE%\OneDrive\Desktop\Cuby Studio Workspace\cuby-studio-variant-b\docs\model-home\aspen\export\` (`aspen-house.glb` 4 MB, `aspen-house-furnished.glb` 38 MB, `aspen-with-site.glb` 63 MB; metres, +Y up; `EXPORT-REPORT.md` beside them). Clay anchors in `...\aspen\clay\`. Camera path `D:\renders\aspen-master\cam_path.json`: 780 frames, 30 fps, 13.846 deg/s, radius 38 m, height 7.6 m, target (0.1, 2.0, 3.6).
- Tools: Blender 5.3 at `%ProgramFiles%\Blender Foundation\Blender 5.3\blender.exe` (headless: `blender -b --factory-startup --python <script> -- <args>`). Node 24, git, ffmpeg on PATH, Playwright Chromium. Intel Arc A750 (Cycles oneAPI was not faster in tests), Ryzen 5 3600.
- Measured: Blender Cycles on CPU, about 21 s per 1280x720 frame at 32 samples.
- Codex pass 1 is committed on this branch (commit "Aspen: sea, foliage and CC0 materials, pass 1"). Read `docs/aspen-master/SEA.md`, `FOLIAGE.md`, `CREDITS.md`, and the review renders in `D:\renders\aspen-master\blender-quality-1\`.
- Known gaps after pass 1: (a) sea: the GLB has an `ocean` placeholder node (index 429). Blender replaces it with a flat surface at the app's sea level (Y = -38.5 m) beyond the coastline (`live/src/landscape/ocean.ts`, `coastalSite.ts`, `terrain.ts`). Frame 390 shows it, but the water reads flat and grey: it needs a better shader (fresnel, sky reflection, wave detail); (b) foliage: 657 hillside cards are now 12 mixed sage, buckwheat and bunchgrass variants, but the inland hills are smooth and the mature tree canopies stay dark; (c) materials: CC0 Ground110, Concrete034 and Wood051 are on terrain, paving and deck, so check them in close crops; (d) no construction choreography or flythrough in Blender yet.

## 3. Specs (authoritative, in this order)
1. `docs/model-home/aspen/STORYBOARD-V4-CORRECTIONS.md` (wins on conflicts)
2. `docs/model-home/aspen/HANDOFF-COWORK.md`, `PROMPT-BIBLE.md` (sequence, realism bar, architecture lock, QA list)
3. `tools/agents/aspen-master-scene-1.md`, `aspen-master-choreo-1.md` (the seconds table), `aspen-master-qa-1.md`
4. `docs/model-home/aspen/STYLE-DIRECTION-V2.md` (finish and light per style)

Film rules:
- 780 frames, 26 s, camera exactly as `cam_path.json`. Never ease, pause or edit the camera.
- Build (seconds): 0-1.6 cleared lot, staked and strung, site equipment; 1.6-4.6 helical piles and caps; 4.6-9.75 galvanized steel frame (joists, tracks, C-studs, headers, rafters); 9.75-13 rough-ins (ducts, pipes, conduit); 13-16.25 insulated wrap panels and roof sheets; 16.25-20 cladding, trim, deck boards; 20-23 glazing, sliders, garage and entry doors; 23-26 solar panels laid on every roof (decision D3).
- Every part is a physical object that travels a visible path. Nothing fades, scales from zero or pops. Structure is galvanized steel until the cladding stage. No cranes, excavators or trucks. Parts may ease; the camera may not.
- Architecture = `aspen.ts` (12 flat roof sections and one ADU shed roof, 4-car garage with four solid doors, ADU turned 20 degrees, deck over two walk-out suites). Add no floors, gables or windows.
- Sea: see decision D1.

## 4. Higgsfield: lean on it, safely
- Before any call, load the schemas (ToolSearch): `balance`, `models_explore`, `generate_3d`, `scene_builder_3d_*`, `generate_video`, `transactions`. Read each one.
- Check the trial: `models_explore {unlim:true}`. Pass `use_unlim:true` only if `unlim.available` is true, and confirm the first job bills to the trial (compare `balance` and `transactions` before and after). If the trial is not active, stop and ask the owner. Do not spend credits without the owner's yes for each batch, with the estimated cost stated first.
- Use Higgsfield for assets that feed Blender: `generate_3d` or the scene-builder tools for furniture, planting and props as GLB. Import each into Blender, check scale, pivot and polygon count. Image models give reference plates only, not seamless textures; use CC0 PBR (ambientCG, Poly Haven) for surfaces.
- Never use `gpu_rent*`, `gpu_rental*` or any paid rental tool.
- Video, step 2 only, after G5: `generate_video`, model `seedance_2_5`, mode `omni_reference`, start and end frames taken from the Blender master, 720p, 8 s, `generate_audio` false. One job at a time. Seedance restyles or refines inside each segment; the Blender master keeps camera and geometry. Reject any segment that changes window count, roof planes or footprint.
- The owner said scripting is allowed. The trial terms (as pasted by the owner) say manual use only, no scripted batching. Do not automate Higgsfield calls until the owner confirms which applies. Default: manual.
- Report credits before and after each batch. Stop after three failed jobs in a row.

## 5. Decisions (the owner confirmed all five defaults on 2026-12-03; log each in `tools/aspen-master/CONFLICTS.md`)
- D1 Sea: default = owner's V4 rule: no sea in finished views; sea visible mid-orbit on the street side. The older Blender brief asked for sea on the +Z side from the start camera. Confirmed by the owner: use this default. Only ask again if the default fails G1.
- D2 Roof: `aspen.ts` as built. (The older master direction said one 8-degree monoslope.)
- D3 Solar: last 3 s of the build (23-26 s), after glazing. (The older brief said no solar.)
- D4 Setback: `aspen.ts` garage face, 12.1 m from the street edge. (The older brief said 18.3 m.)
- D5 Finish: style A, Modern Farmhouse (owner's V4 default). (The older brief said Coastal Modern.)

## 6. Plan and gates
- Phase 0: clone; `node tools/aspen-master/gl-check.mjs --gpu` shows WebGL2. Gate: repo at the pushed commit, clean.
- Phase 1, geometry and sea: import `aspen-with-site.glb`; counts match `EXPORT-REPORT.md`; add the sea from the app's sea level and coastline; render frames 0, 390, 779 at 1280x720 and 32 samples. G1: sea visible mid-orbit on the street side and absent from the deck-side finished views; nothing floating or intersecting.
- Phase 2, materials, foliage, light: CC0 PBR for terrain, paths and deck; species-mixed foliage, varied scale, no repeated clones; HDRI `D:\renders\aspen-master\assets\kloofendal_48d_partly_cloudy_puresky.hdr`; sun azimuth -36, elevation 10, colour #ffd4a3; AgX view transform. G2: three 100% crops reviewed; no clipped stucco or sea above 0.98 on more than 2% of pixels.
- Phase 3, choreography: moving parts per the seconds table, in Blender. G3: no-pop and no-float checks at t = 3, 7, 11, 15, 18, 23 (bounding-box overlap for attached parts); eight smoke frames viewed.
- Phase 4, draft: 780 frames at 1280x720, 32 samples, detached and resumable (skip frames that exist). G4: frame-difference spikes above 3x the median explained; camera check passes; loop closure compares frame 0 with frame 779.
- Phase 5, master: resolution from timing (2560x1440 if under 12 s per frame at final samples, else 1920x1080). Encode `aspen-build-master.mp4` with ffmpeg (H.264, CRF 14, yuv420p, 30 fps). G5: plays, 26.0 s long, size reported, contact sheet every 39 frames viewed.
- Phase 6, video pass: section 4, after G5, with the owner's approval.
Report each gate with its numbers. Do not claim a gate passed without them.

## 7. Rules (owner, hard)
- No deploy, no publishing, no Netlify, no uploads of renders anywhere. Renders, frames, MP4s and GLBs are never committed.
- Push only code and docs, only to `aspen-master-local`. Never push to `main`. Commit messages end with the attribution line the system gives you.
- Never read or use private client data: anything named la-rebuild, laRebuild*, privateParcel*, private-assets, docs-private or la-rebuild-parcel.bin. The render is generic Aspen on a generic lot.
- No secrets in files, logs or prompts. The owner does all sign-ins.
- Heavy output goes on D: (`D:\renders\aspen-master`), never inside OneDrive.
- Out of scope now: the website (see `HANDOFF-COWORK.md`), any Ergo spend, Unreal Engine.
- Be honest about what is unverified.

## 8. Report back
Per-gate results with numbers; per-frame times; decisions D1-D5 as applied; files and sizes; what still looks wrong; Higgsfield credits before and after; the commit hash.
