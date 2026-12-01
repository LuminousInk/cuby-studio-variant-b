TASK=sky-landscape-3. Read tools/agents/COMMON.md and docs/borg/render-recipes.md first.
Owner (repeatedly): "Don't make the sky look overcast, make it look as good as if it was rendered in UE5", "the gallery renders look like Roblox". The real-time exterior is what people see first
(hero, orbit, terrace, aerial, and the view out of every window). Improve the REAL-TIME scene (WebGL, three.js) without breaking the performance work (desktop-perf-2).

## References
- /tmp/cuby-shots/ref-varA/ (Variant A stills) and docs/references/arcware/house-configurator-1.jpg and -2.jpg (the owner's UE5 target look: soft sun on interiors, deep blue sky with
  structured clouds, sunlit forest, water). tools/gemini-ab.mjs and tools/gemini-qa.mjs for blind A/B scoring (Gemini often 429s: retry later; fall back to your own careful side by side review).
- Known gaps from earlier reviews: no layered atmospheric haze on distant hills, sparse foreground planting, bare dark lawn, flat sky colour near the horizon, weak sun glare, harsh ocean
  horizon, clouds too uniform, shadows a little cold, interiors lit too evenly.

## Do (measure before and after; screenshots at phone and desktop, medium and high tier, every public home plus the private LA home)
1. SKY. Deep blue at the zenith to warm pale horizon with a physically plausible gradient at golden hour, midday and dusk; a bright sun disc with soft glare/bloom (cheap), cloud shading
   from the sun (lit tops, darker bases, silver lining at low sun), cloud variety and slow drift, no overcast greyness, stars at night. Keep the existing takram atmosphere/clouds pipeline; tune
   and extend it; do not add per-pixel ray marching on the medium tier.
2. DEPTH. Layered aerial perspective: distant ridges in 3-4 haze layers with cooler value shifts, valley haze at golden hour, ocean haze at the horizon, believable sun glitter on the ocean.
3. GROUND AND PLANTING. Richer lawn (colour variation, subtle mowing stripes, wear, soft edges where lawn meets mulch and stone), denser and more varied foreground planting near the terrace and
   paths (grasses, agave, succulents, shrubs, flowering accents) using the existing instancing and LODs; trees with better silhouettes; rocks and gravel. Respect the tier budgets
   (medium/low use fewer instances with the same composition).
4. LIGHT AND GRADE. Warmer sun and cooler sky fill, softer shadow penumbra, subtle contact shadow under eaves and planters, filmic tone mapping tweaks (AgX stays), gentle bloom on specular and the
   sun, very subtle vignette, a tasteful colour grade per time of day; exposure adaptation when moving between inside and outside. Windows seen from outside show the lit interior convincingly;
   windows seen from inside show the same sky and landscape (consistent with the exterior).
5. PERFORMANCE GUARD. Run tools/qa/perf-layers.cjs and perf-stages.cjs before and after on the integrated tier; scene time may not grow more than 5 percent, phone draw calls and memory within +5 percent.
   Anything expensive must be gated to the high tier or baked once per home load (as the ground cache is).
6. A/B. For each home produce before/after hero, terrace/porch and aerial at golden hour and midday, and judge blind with Gemini (tools/gemini-ab.mjs) or a careful self review; keep only changes
   that win.

## Constraints
- Artifact only: no network at runtime, no WASM, no deploys, no pushes. Public build must not contain LA Rebuild data.
- Do not touch the UI chrome or panels (ui-* tasks), furniture/staging/catalog (furniture-* tasks), or the site folder.

## Acceptance
- /tmp/cuby-shots/sky-landscape-3/: before/after pairs for every home (phone and desktop), perf table, A/B results, a plain statement of what is still short of UE5 and why.
- tsc, vitest (goldens rebaselined only if intentional and stated), build green; tools/qa-journey.cjs passes.
