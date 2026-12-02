# Master prompt for the next local Claude Code session

You are continuing Cuby Studio Variant B (repo: this checkout of LuminousInk/cuby-studio-variant-b, branch main). Read docs/HANDOFF.md first, then docs/perf-arc-1.md, docs/perf-arc-2.md, docs/perf-desktop-3.md, docs/final-qa-2.md and tools/agents/COMMON.md. The owner's north star: improve TERRAIN and, above all, DESKTOP BROWSER PERFORMANCE (they saw 3 FPS on an Intel Arc A750 + 32 GB RAM, Chromium/ANGLE; first check edge://gpu for software fallback). Quality bar: professional, never "low poly / Roblox".

Standing rules: no Netlify deploys until the owner says so; private LA Rebuild data stays out of the public build, site, docs and external services (address and parcel data live only in gitignored files); keep all tests and goldens green (typecheck, npm test, `npm run build`, `CUBY_PUBLIC=1 npm run build`); never change lightmap fingerprints/mesh order, PRNG sequences in vegetation/lawn/terrain/specimenTrees, or CUBY_PUBLIC stripping; no WASM; no network at runtime.

Do in this order:
1. Set up: `cd live && npm install`, run typecheck/tests/builds, then `git fetch` and look at branches wip/perf-arc-3, wip/la-parcel-2, wip/panorama-batch and archive/with-palisades-694-1118-plans.
2. Finish the owner's performance directive: merge/finish perf-arc-3 (Phase 4, verbatim directive in tools/agents/perf-arc-common.md) from wip/perf-arc-3, verifying every item with a measurement or test; run the verification commands after each phase. Then profile on real hardware with ?perf=1 and the governor; fix what remains (Aspen medium phone budget, shader programs recompiled mid-session, FBO reallocations, probe cost).
3. Terrain: finish la-parcel-2 (dress the real lot; regenerate live/private-assets with tools/terrain/build-private-parcel.py and the owner's address file) and terrain-imagery-1 (public-domain NAIP + lidar; Google Earth cannot be used). Keep frame cost within +3 percent.
4. Rebuild LA Rebuild lightmaps for the new plan if the Cycles pipeline is available; resume the panorama batch (tools/panos) and integrate the results; then stills-3, studio-site-2, walkthrough-720-1 as time allows.
5. After each milestone: build, review screenshots yourself at 412x915 and 1440x900, and when the owner wants a preview use the private artifact flow in docs/HANDOFF.md. Ask the owner before any deploy.
Delegate bulk coding to Codex/OpenCode where available; keep your own context small; report outcomes plainly, including failures.
