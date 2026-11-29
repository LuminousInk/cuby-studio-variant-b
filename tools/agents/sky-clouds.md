TASK=sky-clouds. Read tools/agents/COMMON.md first and follow it.

## Why
Every exterior view (and the landing page / gallery stills) shows clouds as flat white cotton-ball blobs with noisy
hard edges on a saturated blue sky — see /tmp/cuby-shots/exterior-realism/contact-1730.jpg and contact-1200.jpg. It is
the first thing that makes the scene read as a game. Clouds come from @takram/three-clouds (+ three-atmosphere) set up
in live/src/engine/sky.ts (and wherever clouds/quality settings live; an earlier task "clouds-marine" tuned a marine
layer for the Pacific Palisades coast).

## Goal
A believable Southern California coastal sky: mostly clear or thin high cirrus/altocumulus with soft edges, or a
realistic marine layer near the ocean horizon; correct sky gradient (paler near the horizon, aerial perspective on the
distant hills/ocean), golden hour with warm-lit cloud undersides, blue hour at dusk. No blobby, noisy, evenly spaced
cumulus. Reference: Variant A's Cycles stills (/home/user/luminousink/5686g/studio/public/gallery/, read-only) and our
own Cycles stills in live/public/assets/presentation/*-still-*.webp.

## Work
1. Tune takram clouds (coverage, layer altitudes/thickness, shape/detail textures and their scale, density, local
   weather texture, temporal upscaling / resolution scale per tier) or, on low tier, replace them with a cheap
   high-quality alternative (e.g. a baked cloud dome texture blended into the atmosphere) — keep it CSP-safe (no WASM,
   bundled files only; the clouds' .bin assets are already bundled under live/public/assets/atmosphere/).
2. Per time of day: 12:00 mostly clear with a few soft high clouds; 17:30 warm-lit; 20:00 blue hour; night stars.
3. Make sure reflections (ocean, glass) and the environment map pick up the new sky consistently.
4. If the landing images (live/public/assets/landing/*.webp) or gallery stills were captured from the real-time
   renderer, re-capture them with the same tooling the exterior-realism task used, after your change.

## Constraints and acceptance
- Phone low/medium: no extra draw calls; cloud cost on low must not increase (ideally decrease). At most +3 files.
- Before/after contact sheet: hero view of all six homes at 12:00 and 17:30 plus one dusk view; Gemini critique
  "does the sky look like a real photograph of coastal Los Angeles? 1-10" before/after (target >= 7).
- tsc clean, relevant vitest suites green, three headed smoke runs without console errors.
