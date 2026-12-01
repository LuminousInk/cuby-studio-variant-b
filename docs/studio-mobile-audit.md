# Cuby Studio mobile landing audit

Playwright served `site/demo/public` locally and intercepted `/studio/app/` with the repository’s same-origin handshake fixture. The base revision was `79b08ca`. The five phone captures used Chromium touch emulation at device scale 2. The desktop crop used a mouse at device scale 1. The browser recorded zero external requests, page errors or layout shifts in the viewport matrix. The timings are single local runs with no network throttling. App reveal timings measure the fixture handshake.

## Viewport captures

| CSS viewport | Before | After | First contentful paint | Hero WebP |
| --- | --- | --- | ---: | ---: |
| 360 × 640 | [Before](/tmp/cuby-shots/studio-mobile-1/before-360x640.png) | [After](/tmp/cuby-shots/studio-mobile-1/after-360x640.png) | 132 → 96 ms | 34 → 34 kB |
| 390 × 844 | [Before](/tmp/cuby-shots/studio-mobile-1/before-390x844.png) | [After](/tmp/cuby-shots/studio-mobile-1/after-390x844.png) | 84 → 68 ms | 129 → 56 kB |
| 412 × 915 | [Before](/tmp/cuby-shots/studio-mobile-1/before-412x915.png) | [After](/tmp/cuby-shots/studio-mobile-1/after-412x915.png) | 124 → 80 ms | 129 → 56 kB |
| 430 × 932 | [Before](/tmp/cuby-shots/studio-mobile-1/before-430x932.png) | [After](/tmp/cuby-shots/studio-mobile-1/after-430x932.png) | 120 → 96 ms | 129 → 56 kB |
| 844 × 390 | [Before](/tmp/cuby-shots/studio-mobile-1/before-844x390.png) | [After](/tmp/cuby-shots/studio-mobile-1/after-844x390.png) | 164 → 116 ms | 129 → 129 kB |
| 1440 × 900 | [Before](/tmp/cuby-shots/studio-mobile-1/before-1440x900.png) | [After](/tmp/cuby-shots/studio-mobile-1/after-1440x900.png) | 164 → 112 ms | 129 → 129 kB |

[Before and after contact sheet](/tmp/cuby-shots/studio-mobile-1/comparison.jpg) · [Before measurements](/tmp/cuby-shots/studio-mobile-1/before.json) · [After measurements](/tmp/cuby-shots/studio-mobile-1/after.json)

## What changed

- The old portrait layout repeated both launch actions in a dock, which occupied the bottom 65 px on first view. At 844 × 390, the heading was cut off and both launches started below the fold. The full-width photo now leads into “Design your Cuby home in 3D,” and **Open Cuby Studio** and **Start from scratch** both fit above the fold. At 360 × 640 their targets begin at y=535. At 844 × 390 they begin at y=270. The launch dock appears after the hero has scrolled away.
- The previous header brand target was 23 px tall on phones and the footer’s main-site link was 22 px tall. Standard links, buttons, filters and range touch areas meet the 44 px minimum in the revised layouts. The geometric room selection on the floor-plan drawing has a 44 px room picker covering the same choices. Descriptions, home facts and gallery details are now 16 px or larger. Small type is reserved for captions, status labels and the matching Cuby Studio tab.
- The baseline header ignored the simulated 44 px top inset, and the landscape hero used a 34 px text gutter with a simulated 47 px side inset. The updated layout respects both insets and keeps the launch button above the 34 px portrait or 21 px landscape bottom inset. The main site’s dock lives on the main site. Studio reserves space beneath its own footer so the return link stays reachable above the dock. [Portrait before](/tmp/cuby-shots/studio-mobile-1/before-390x844-safe-area.png) · [Portrait after](/tmp/cuby-shots/studio-mobile-1/after-390x844-safe-area.png) · [Landscape after](/tmp/cuby-shots/studio-mobile-1/after-844x390-safe-area.png) · [Footer with dock](/tmp/cuby-shots/studio-mobile-1/after-390x844-dock-safe-area.png)
- The photo fills the hero width, with the portrait crop centered on the entry and cedar façade. Landscape retains a broader view of the house. The extra 960 px fallback WebP reduces the common portrait hero transfer by 57%. Below-fold images use local responsive WebPs, native lazy loading and fixed aspect ratios. At 412 px and 430 px the browser fetched about 327 kB of imagery before scrolling in this run, down from 717 kB. The assembled site retains its responsive still catalog.
- Horizontal drags still change the finish and time of day. In the baseline, a vertical gesture changed the range value on touch-down. After the fix, a vertical drag moved the page 83–92 px in the touch matrix and kept both values steady. Desktop mouse and keyboard controls still work. [Desktop controls before](/tmp/cuby-shots/studio-mobile-1/before-1440x900-controls.png) · [Desktop controls after](/tmp/cuby-shots/studio-mobile-1/after-1440x900-controls.png)
- The gallery’s old two-column phone grid did not swipe. Each phone viewport now snaps to the next image, shows a peek of its neighbor and gives a position counter and 44 px arrow buttons. Filtering restarts at the first image. The desktop gallery grid and shareable lightbox remain available. [Before gallery](/tmp/cuby-shots/studio-mobile-1/before-390x844-gallery.png) · [After swipe](/tmp/cuby-shots/studio-mobile-1/after-390x844-gallery.png)

## Verification

- The landing had no document overflow across the six capture sizes or the additional 280–1920 px width sweep. All five floor plan routes fit at 280 px.
- Background iframe insertion followed first contentful paint in all six after captures. The local fixture suite covered warm launch, backing out, blank-lot launch, home switching, failed boot and seven fallback cases. Warm clicks reached the visible fixture in 13 ms on both desktop and phone in the final full suite. The assembled page also skips background app requests when connection information is absent or the browser reports Save Data, reduced data, cellular, metered Wi-Fi or a slow connection. OS-level metering is available only when the browser exposes a signal. [Studio fixture suite](/tmp/cuby-shots/studio-mobile-1/suite-final.log)
- The assembled desktop smoke test exercised video pause and play and verified that an interior preview retains its explicit `?home=woodland-modern&view=great` deep link with a warm embed. The existing embed protocol can switch homes and create a blank lot. Camera-specific links use their standalone URLs. [Additional checks](/tmp/cuby-shots/studio-mobile-1/extra.json)
- `npm run typecheck`, `npm test` and `vite build` passed in `live/`. Vitest ran 391 passing tests and skipped 3. The landing page changes are independent of the app build.
