TASK=exterior-realism. Read tools/agents/COMMON.md first and follow it.

## Why
Exteriors are what the owner and clients see first (landing page, gallery, hero views). Gemini rated the landing
renders 4/10, citing flat glazing and foliage (/tmp/cuby-shots/landing/gemini-final.log), and the lighting task left
clipped highlights (/tmp/cuby-shots/lighting-parity/gemini-after.txt). Reference for the target look: Variant A's
offline Cycles stills in /home/user/luminousink/5686g/studio/public/gallery/ (read-only) and our own Cycles stills in
live/public/assets/presentation/*-still-*.webp. Make the REAL-TIME exterior get visibly closer to those.

## Work (priority order; screenshot hero/front/aerial of all six homes at 12:00 and 17:30 before you start)
1. Glazing: windows currently read as flat light panels. Physically plausible glass: Fresnel reflection of the sky/
   environment (and the landscape where a cheap planar/box-projected or SSR-on-high approach allows), a darker
   reflective look at grazing angles, and a believable view INTO lit interiors (interior-mapping / parallax-cubemap
   style shader using the room probes or a small per-room captured cubemap, or the real interior geometry where
   visible). Frames/mullions must not look like stickers. Night: warm interior glow.
2. Foliage: trees/shrubs/grasses (src/landscape/vegetation.ts, coastal.ts, ez-tree, the scanned plant models): leaf
   translucency (back-lit glow at golden hour), wrap/subsurface-ish diffuse, proper alpha-to-coverage or dithered
   alpha with TAA-friendly settings, gentle wind animation (vertex shader, phone-cheap), less uniform colour, ground
   contact (AO/dirt under shrubs). Lawn: break up tiling, add subtle colour variation and mowing stripes if cheap.
3. Highlights and tone: fix clipped highlights on white stucco/siding and sky (tone mapping / exposure curve / sun
   intensity balance), keep golden hour warm and shadows open, not crushed.
4. Hardscape and details: driveway/path edges, contact shadows where house meets ground, gutter/fascia shadow lines,
   subtle roof material variation, outdoor lights at dusk.
## Constraints and acceptance
- Phone low/medium: draw calls/triangles within +10%, no new full-screen passes on low; expensive bits only on high.
- Artifact files: at most +10 new files (currently ~273 of 512).
- If the landing page stills (live/public/assets/landing/*.webp) or gallery stills were captured from the real-time
  view, re-capture them with the improved renderer using the existing capture tooling (see tools/render-presentation.cjs
  and how the landing task captured them) so the first impression improves too.
- Report: before/after contact sheet of all six homes (hero + one other exterior view, 17:30), Gemini score before/
  after (target >= 6/10), fps/calls/triangles phone low+medium and desktop high, tests, goldens regenerated.
