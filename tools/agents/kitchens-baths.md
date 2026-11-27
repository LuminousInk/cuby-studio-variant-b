TASK=kitchens-baths. Read tools/agents/COMMON.md first and follow it.
Goal: kitchens and bathrooms that survive a close look — they are where configurators most often look fake.
Today kitchens/baths are procedural boxes (src/furniture/procedural/kitchen.ts, bath.ts; types kitchenRun, island,
vanity, toilet, tub, shower). Make them read as high-end Palisades fittings: shaker or slab cabinet fronts with real
reveals and edge highlights, integrated handles/pulls, quartz/marble counters with eased edges and waterfall islands,
under-cabinet light strips, tiled backsplash (CC0 tile textures from Poly Haven/ambientCG — pack into the existing
texture set; respect the artifact file budget), built-in appliances (panel-ready fridge, induction cooktop, wall
ovens, range hood, dishwasher seams), brushed faucets and fixtures, frameless glass shower with a linear drain,
freestanding tub shape, wall-hung vanity with vessel/undermount basin, mirror with backlight, towels. Use Poly Haven
CC0 models where a good one exists (faucets, bottles, plants), otherwise detailed procedural geometry with bevels.
Keep footprints identical (layout lint and goldens: regenerate only kitchen/bath furniture goldens, list them).
Verify kitchen and bath walk views in every home (phone medium + desktop high); gemini-qa "luxury kitchen/bath?".
