TASK=photo-mode. Read tools/agents/COMMON.md first and follow it.
Goal: one-tap marketing-grade stills. Photo mode (src/engine/photo.ts, PhotoPanel) uses gkjohnson/three-gpu-pathtracer.
Do: make it produce clean, beautiful renders fast: physical sky/sun from the new atmosphere as the environment
(src/engine/sky.ts), proper exposure + AgX matching the real-time look, depth of field option (pathtracer physical
camera), the library's denoiser (DenoiseMaterial or equivalent shader denoise; no WASM), progressive preview with a
quality bar, tiles/resolution choices, preset shots per home (hero, aerial, great room, primary) and a "Render all"
gallery, save PNG through the same download path the app uses (src/ui/save.ts / downloads capability), sensible
mobile fallbacks (lower samples/resolution). Verify renders of 2 homes (exterior + interior) in the headed harness;
gemini-qa "is this a photoreal architectural render?".
