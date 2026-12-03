# Reference analysis: blueprint-360-demo (measured 2026-12-02)

Source: https://blueprint-360-demo.vercel.app/ ("Pennwick Custom Homes - From blueprint to front door"), inspected directly in a browser. The owner: "this is really what I want", but with (1) much better configuration: **furniture styles in addition to finishes and materials**, (2) the build section about **30% shorter**, (3) really stunning, because the average landing-page visitor stays under 60 seconds.

## What the reference does (measured)
- Next.js static page, one pinned **build** section of **52,876 px = 25.0 screens** on a 2,111 px viewport; whole page 28.5 screens (build 25, kitchen 1, bath 1, backyard 1, summary 0.4).
- **11 stages** (counter "01 / 11"), each with a week tag and one line, e.g. "Week 3 - Rock-solid foundation. Poured concrete walls, waterproofed and backfilled."
- Build drawn on a single full-bleed `<canvas>` (288 x 810 internal) from **236 JPG frames, about 17.9 MB** total transfer. No video element, no animation library (plain scroll listener).
- Mobile-first: stills are **1080 x 1934 (9:16)**.
- "Make it yours": two **stacked images** (a cabinet base JPG plus a countertop **transparent WebP overlay, about 55 KB**) so two choice groups combine freely without rendering every combination. Chips show a price delta ("Included", "+$6K-$9K"). Bath: 4 full-image looks. Backyard: chips toggle Pool / Half-Court / Putting Green over a base image.
- Closing "Your build" summary card: chosen options, ballpark price, "Share with your partner", CTA.
- "Watch the build" button (autoplay) on the first screen. Brass lamp + blueprint photo as the first frame: strong, tactile, premium. Serif display type, mono labels, cream-on-near-black.

## Our targets (beat the reference)
1. **Build scroll <= 17 screens** (30% shorter than 25), **9 stages** (not 11), about 1.9 screens per stage; **150 frames or fewer**, 1280 px wide WebP; initial payload <= 6 MB, first frame under 1.5 s on mid-range mobile.
2. **First 10 seconds earn the next 50:** first screen is the finished Aspen at golden hour, with one tap-to-try swatch row visible without scrolling (instant gratification) and a clear "Watch it get built" control (autoplay 20 s). Never a blank or loading state: show a blurred first frame instantly.
3. **Furniture styles + finishes + materials, layered:** a room = base render + independent overlay layers: cabinets, counters, flooring, wall color, **furniture style set (4 styles per key room)**, lighting mood. Swaps crossfade in under 150 ms. A "selection sheet" summary with share link and printable sheet. No prices unless the owner supplies them (the reference's ranges are demo values).
4. **Stunning bar:** cinematic dark palette, serif display + mono labels, cedar-orange accent from the facade, film grain, eased scroll (the scrubber lerps toward target frame so it never feels stuck), a sticky stage HUD ("04 / 09 - Frame"), parallax on type only, haptic-feeling swatches, reduced-motion fallback with soft crossfades.
5. **Honesty:** until real images exist, use the 12 clay captures of the real Aspen model (docs/model-home/aspen/clay) as interim stand-ins, with CSS blueprint/wireframe/wipe treatments for early stages, so the page is already attractive and demonstrable.

## Technical approach for layered configuration (UNVERIFIED until smoke-tested)
- Per-surface **ID masks** rendered from the existing Aspen 3D model (flat colour per surface: cabinets, counters, floor, walls, sofa, rug...) give pixel-exact alpha for finish overlays on top of any furniture-style base image.
- Furniture styles = full-frame base variants of each key room (empty room clay anchor edited with a style prompt); finishes = masked texture overlays composited in the browser (canvas `globalCompositeOperation` multiply/overlay/source-in) or pre-baked WebP overlays like the reference.
- Risk: generated furniture styles must keep the room geometry identical (use the clay anchor plus a strict "do not change architecture" prompt; reject drift in QA). Overlay realism may need per-finish pre-baked WebP overlays rather than live multiply blending.

## Not verified
Exact easing/timing of the reference, whether the autoplay is time-based, desktop layout (the viewport inspected was a 767 px wide emulation), network behavior on slow connections.
