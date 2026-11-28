TASK=varA-furniture. Read tools/agents/COMMON.md first and follow it.
Goal: furniture at least as good as Variant A's. Study /home/user/luminousink/5686g/studio: its Objaverse (CC BY 4.0
Sketchfab) furniture pipeline (tools/fetch_objaverse.py, tools/objaverse.json, tools/build_assets.mjs, model-credits),
src/engine/interior/ (catalog styles, placement, decor), src/engine/models.ts + standins.ts. Bring the better models into
our app: reuse their already-built web assets where licences allow (copy from their public/assets with attribution) or
re-fetch via their scripts, mapped onto our furniture types/catalog (src/furniture/: catalog.ts, assetModels.json, fitted
to procedural footprints), choosing the most realistic model per type; keep our layout solver and lint. Add an in-app
Credits panel listing every CC BY model (title, author, link). File cap: our artifact is at ~505/512 files — pack
textures (e.g. one atlas per model or base64-embedded images inside the model JSON so each model is ONE file), and delete
superseded Poly Haven models. Verify walk views of every home (phone + desktop) before/after; gemini-qa on realism.
