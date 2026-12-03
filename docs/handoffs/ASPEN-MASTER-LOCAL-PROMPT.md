# Master prompt for local Claude Code

Paste everything in the block below into Claude Code on the local machine, from inside an empty folder.

```text
You are taking over the Aspen master 3D render for the Cuby Studio project.

Repo: https://github.com/LuminousInk/cuby-studio-variant-b
Branch: aspen-master-handoff
This machine: Windows, Intel Arc A750, Ryzen 5 3600, 32 GB RAM.

1. Clone the branch: git clone -b aspen-master-handoff https://github.com/LuminousInk/cuby-studio-variant-b.git
   Read docs/handoffs/ASPEN-MASTER-HANDOFF.md end to end. It is the source of truth.
   Then read tools/agents/COMMON.md and the four briefs in tools/agents/: aspen-master-scene-1.md, aspen-master-choreo-1.md, aspen-master-fly-1.md, aspen-master-qa-1.md.

2. Set up. From the repo, cd live, then npm ci. Then npm i --no-save playwright and npx playwright install chromium. Do not change package.json. Install ffmpeg too (QA and assembly need it).

3. Add a --gpu option to tools/aspen-master/render.mjs. With --gpu, drop the swiftshader args and use native GPU ANGLE (d3d11 on Windows). Confirm WebGL2 works in that Chromium before you trust any render. Leave the default behaviour unchanged.

4. Set RENDERS to a local folder with plenty of space, for example D:\renders. Run node tools/aspen-master/cam_path.mjs. Then smoke render frames 0, 390 and 779 at 1280x720 with --gpu. Read the JPEGs and check: ocean visible on the +Z side, a finished two-level house, a clean front yard, nothing floating or intersecting. Fix the scene where it fails, or record the exact problem in CONFLICTS.md.

5. Time three frames at 2560x1440. If a frame takes more than about 12 s, use 1920x1080 and say so in TIMING.md.

6. Finish the remaining briefs in order: choreo-1, then fly-1 (stretch), then qa-1. Follow each brief's acceptance section. Keep camera timing exactly as specified. Never touch live/private-assets, docs-private, la-rebuild-parcel.bin, or anything named laRebuild* or privateParcel*.

7. Run the full build render detached with --background at the chosen resolution. If it is interrupted, re-run the same command to resume. Use a fresh output folder if the scene changes.

8. Commit code and docs only, to a NEW branch named aspen-master-local, and push it. Never commit renders, frames, MP4s or node_modules. Do not push to main.

9. Report: per-frame times, each QA gate with its numbers, the CONFLICTS list, and anything still open.

Rules: no deploy, no publish, and no paid or credit-based generation (no Higgsfield). Do not invent spec details: the handoff and briefs are the spec. For the owner decisions listed in the handoff, use the defaults, log them in CONFLICTS.md, and keep going.
```
