TASK=gallery-tour. Read tools/agents/COMMON.md first and follow it.
Goal: the "wow" presentation layer Variant A has: a filterable render gallery with deep zoom (OpenSeadragon, BSD-3 — not
installed: vendor a minimal deep-zoom with pinch/pan yourself or note the dependency) and 360° photo tours per home
(path-traced or Cycles equirectangular panoramas at key rooms with hotspots to walk between stops and "Explore in 3D" to
the same viewpoint; Variant A uses Photo Sphere Viewer — vendor or reimplement a small equirect viewer in three.js).
Generate the panoramas/stills for our homes yourself. Respect the 512-file cap (budget ~20 large WebPs total). Verify phone
+ desktop, gemini-qa on the gallery and a pano.
