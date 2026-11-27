TASK=sky. Read tools/agents/COMMON.md first and follow it.

Goal: photoreal, physically based sky, sun and aerial haze for Pacific Palisades, driven by the real sun position, plus
a believable Pacific Ocean — by integrating takram-design-engineering/three-geospatial (MIT):
`@takram/three-atmosphere` (Bruneton precomputed atmospheric scattering: sky, sun/sky light, aerial perspective as a
`postprocessing` Effect, stars) with `@takram/three-geospatial` (Ellipsoid/Geodetic → ECEF), vanilla APIs only.

1. Place the scene at Pacific Palisades (lat 34.045 N, lon 118.53 W, ~60 m elevation): build the world→ECEF transform
   for a local East-North-Up frame (our world is y-up; check src/engine/sky.ts / site.sunAzimuth to keep the existing
   north convention so shadows on the houses don't flip). Generate the precomputed atmosphere textures at runtime
   (PrecomputedTexturesGenerator or equivalent; no .bin fetch unless you ship the files under public/assets and load
   them by relative URL — CSP forbids data: fetch and WASM).
2. Sky: render the physically based sky as the background for exterior views (replace the HDRI background); add the
   AerialPerspectiveEffect into our EffectComposer chain in src/engine/post.ts (before tone mapping; we use AgX) so
   distant hills and the ocean get real atmospheric haze; drop or reduce the old linear THREE.Fog where it duplicates.
3. Sun: the time-of-day slider (Engine.setHour, 5:00–22:30) must set the true solar position for Pacific Palisades on a
   pleasant date (default Sept 20; keep it a constant in one place). Drive the DirectionalLight direction/colour/
   intensity from the atmosphere's sun irradiance; keep the static shadow map updating when the hour changes (see how
   Engine marks shadowsDirty). Night: stars (if the package's star data can be shipped CSP-safely) and moonless dark sky.
4. Image-based lighting must match the sky: regenerate scene.environment from the atmosphere sky (e.g. render the sky to
   a cube camera → PMREMGenerator, throttled to when the hour changes) instead of the fixed day/dusk HDRIs, so
   reflections and ambient follow the time of day. Interiors use per-room probes (src/engine/probes.ts) — keep them working.
   Photo mode (three-gpu-pathtracer, src/engine/photo.ts) must still get a sensible environment.
5. Ocean (src/landscape/terrain.ts makes a flat 'ocean' plane at the shoreline): replace it with three's
   `three/addons/objects/Water.js` (MIT) or an equivalent cheap shader: animated normal-mapped swell, Fresnel sky
   reflection, sun glitter path at golden hour; normal map from three.js's examples (waternormals.jpg, MIT — download it
   into public/assets/tex/) or generated procedurally. It is seen from 150 m–2 km away, so keep it cheap.
6. Clouds (`@takram/three-clouds`) only if it runs acceptably on the high tier; off on low/medium.
7. Performance: low tier must not lose more than ~10% fps vs. now; measure before/after with view.cjs (--q low --phone)
   and --q high. Quality-gate expensive parts in src/engine/quality.ts.

Verify woodland-modern and la-rebuild, views hero and aerial, at hours 7, 12, 17.5, 19.5 and 22 (set with
`--actions '[{"eval":"engine.setHour(17.5); 1"},{"wait":5000},{"shot":"..."}]'`), and an interior walk view (great)
at 12 to confirm interiors still look right. Use gemini-qa on the golden-hour aerial and hero shots and fix what it
rightly flags. Expected golden changes: materials/home goldens only if you changed what they snapshot.
