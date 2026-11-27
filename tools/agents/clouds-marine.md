TASK=clouds-marine. Read tools/agents/COMMON.md first and follow it.
Goal: a living Southern California sky. Today every tier renders a perfectly clear sky. Use takram's
`@takram/three-clouds` (MIT, installed; same family as the `@takram/three-atmosphere` sky already integrated in
src/engine/sky.ts / post.ts) to add volumetric cumulus/stratocumulus on the HIGH tier, plus a cheap 2D cloud layer
(procedural shader dome or the library's low-quality preset) on medium, and an optional low "marine layer" haze bank
over the ocean at morning hours (June-gloom feel) that burns off by midday — physically lit by the same sun. Cloud
shadows on the terrain on high if the library supports them cheaply. A "Sky" control (Clear / Fair / Marine layer) in
the light panel. Performance: low tier unchanged; medium ≤ +1 ms equivalent; measure. Verify hero/aerial at 7, 12,
17.5 h on 2 homes (phone medium + desktop high), gemini-qa "do the sky and clouds look real?".
