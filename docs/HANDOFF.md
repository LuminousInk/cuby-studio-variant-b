# Cuby Studio Variant B: handoff (2026-12-02)

Photoreal real-time WebGL home configurator for Cuby steel homes (Pacific Palisades and other styles). Vite 8, React 19, TypeScript strict, three r187, postprocessing, n8ao, three-mesh-bvh, three-gpu-pathtracer, takram atmosphere/clouds. App in `live/`, marketing site in `site/demo/public` (Netlify project `cubytechnologies`, live at https://demonstration.cuby-technologies.com), 3D steel-home source in `site/steel3d`, tools in `tools/`, docs in `docs/`.

## Run it
```bash
cd live && npm install
npm run dev                         # private build (includes LA Rebuild)
CUBY_PUBLIC=1 npm run build         # public build (LA Rebuild stripped)
npm run typecheck && npm test       # full vitest suite (about 415 tests); goldens must stay untouched unless intended
```
Quality tier override: `?q=low|medium|high`. Perf panel: `?perf=1`. 3D clouds: `?clouds=1`.

## What is merged on main (all verified by gates + QA reports in docs/)
Furniture overhaul + design packages, grey glass UI with white Chakra Petch and labelled dock (conspicuous desktop dock with 1-4 key hints), mobile landing + portrait heroes, contact shadows, empty-floor staging in three passes (view-based detector `tools/qa/empty-view.mjs`), ground/grass fix, terrain pass (terrain-pro-1), Variant A style controls (docs/controls-variant-a-vs-b.md), per-home lazy loading + desktop perf (docs/perf-desktop-3.md), Arc/software-fallback + fast-drop governor + no shader churn (docs/perf-arc-1.md, phases 1-2 of the owner's directive), fixed light pool + instancing + shadow throttling (docs/perf-arc-2.md, phase 3), artifact file packing (380 files), LA Rebuild rebuilt to the client plan (la-plan-1), real lot placement (la-parcel-1), professional 3D steel home on the website (steel3d-pro-1, merged, NOT deployed), website header/footer Cuby Studio tab + mobile /studio page (deployed once on 2026-12-01).

## Unfinished work (briefs in tools/agents/<task>.md; the owner's rules are in each)
| Task | State |
| --- | --- |
| perf-arc-3 (Phase 4: React/DOM/compositor, input, CPU geometry, workers; the directive is verbatim in tools/agents/perf-arc-common.md) | WIP on branch `wip/perf-arc-3`, unmerged. Finish, gate, merge. |
| la-parcel-2 (dress the real lot: driveway, planting, ground materials, street, neighbours) | WIP on branch `wip/la-parcel-2`. Private build only. |
| terrain-imagery-1 (public-domain NAIP imagery + lidar canopy for terrain; Google Earth is NOT usable) | Not started. |
| Panorama batch (Cycles 4096x2048, 33 stations): 17 stations rendered | Outputs on branch `wip/panorama-batch` (la-rebuild excluded). Resume: tools/panos/README.md, `tools/panos/tier-batch.sh` is resumable (cache keyed to scene hash). Aspen export needed the pano-export-fix-1 fix (merged). Desert-694/living failed the seam gate (11.99 vs 12 limit) and desert-1118/great was killed once: rerun. LA Rebuild panoramas must be re-exported for the new plan/lot. |
| stills-3, studio-site-2 (also: missing vendor/*.js 404s on the site), walkthrough-720-1 | Not started (depend on the panorama batch). |
| Medium phone tier: Aspen exceeds 250 draws / 600k triangles (final-qa-2) | Open. |
| LA Rebuild baked lightmaps do not match the new plan | Falls back to live light; re-bake needs the Cycles pipeline (tools/bake-lightmaps*). |

## Not in git (regenerate locally)
- `live/private-assets/parcel/site.bin` (real-lot terrain, gitignored): `python3 tools/terrain/build-private-parcel.py --address-file <file with the address> --raw-dir <scratch dir>` (needs network to public USGS/County/OSM services). The address must never be committed.
- `docs-private/` (gitignored client notes), the client plan PDF, panorama raw renders, Cycles venv (`bpy` 5.3 in a venv), `node_modules`.

## Owner rules that still apply
- NO Netlify deploys until the owner says "deploy". To deploy: `tools/site/build-demo.sh <out>` then the Netlify MCP `deploy-site` command; one deploy costs about 15 credits.
- Domain routing for cuby-technologies.com is the owner's to do: docs/DOMAIN-SETUP.md (DNS is at Squarespace).
- LA Rebuild is a real client project: private build only, never in the public build, site, published docs or external services; no Gemini on its frames. Public homes use generic locations only.
- Artifact (private): https://claude.ai/artifact/FqnGFAnNyrmCVyHy7vUa3J (currently v77). Publish flow: `tools/agents/night/prepare-publish.sh`, then the Artifact tool with a files map (removals as null; at most 255 entries and 64 MB per publish, 512 entries per version), then `python3 tools/publish_diff.py live/dist <state.json> --write`.
- Palisades 694/1118 plans are kept (lazily loaded). A full archive exists on branch `archive/with-palisades-694-1118-plans`.

## 2026-12-02 evening: direction change to the Aspen static studio
The owner now wants a Higgsfield-built static studio (scroll-scrubbed construction film + cyclable furnished stills) using the **Aspen** plan.
Everything is in `higgs/` (start with `higgs/README.md` and `higgs/RUNBOOK.md`); plan and open questions in `docs/ASPEN-STATIC-STUDIO-PLAN.md`.
Higgsfield budget is about $50 of credits: quote before spending. The cloud Claude session (not the local one) does the Higgsfield build.
