TASK=studio-site-1. Read tools/agents/COMMON.md first and follow it. Also read tools/agents/studio-protocol.md (the page side of the
protocol is yours; the app side is studio-app-hooks-1, running in parallel: do not touch live/src or site files outside
site/demo/public/studio/** and tools/site/**). Do NOT deploy anything: the orchestrator deploys.

## Context
Cuby's demo site (demonstration.cuby-technologies.com, a static Netlify site; source in site/demo/public, build/deploy script
tools/site/build-demo.sh) has a /studio/ page that the user dislikes. They want it to look and work "more like Variant A's with
the sliders etc.", to be launch-ready, to emphasize that visitors can CUSTOMIZE things, to have a button to START FROM SCRATCH
with a new build, and to be "something to look through while the studio program loads in the background".

Variant A (the user's other project; READ-ONLY checkout at /home/user/luminousink/5686g, branch cuby-studio-variant-a, folder
studio/; never modify it) has the landing you should port. See its React source: studio/src/ui/HomePage.tsx, StyleComparison.tsx
(before/after drag slider + home chips), SiteGallery.tsx, ui/site/{HeroRenders.tsx,StudioProgress.tsx,GalleryLightbox.tsx,
FilterChips.tsx,AriaFilterChips.tsx,ZoomImage.tsx,siteMotion.ts}, galleryCatalog.ts, its FloorPlan component and the CSS
(studio/src/**/*.css). Screenshots of it: /tmp/cuby-shots/ref-varA/varA-landing-top.png, varA-part2.png, varA-part3.png.
Structure to reproduce: sticky header (wordmark, Homes / Compare / Gallery, "Explore in 3D" CTA) -> full-bleed hero render with
kicker, big title, subtitle, two buttons and a "home . light" caption -> "The homes" cards (render, style kicker, name, area/beds/baths,
"Explore home") -> "Compare styles" with chips per home and a draggable before/after slider with labels -> "Style gallery" with
filter chips (All/Exteriors/Interiors/home names), a masonry/grid of renders and a lightbox -> per-home pages with floor plan
(select a room to see its size), finish swatches, "Design your own" CTA.

Use OUR data and brand: the 5 public homes (woodland-modern "Canyon Modern", modern-farmhouse, aspen, desert-694 "Palisades 694",
desert-1118 "Palisades 1118"; NEVER LA Rebuild on the public page: it is a gated client preview linked as a locked card to
studio/private/?home=la-rebuild), Chakra Petch everywhere (fonts in site/demo/public/fonts; no serif display), Cuby orange accent
#FB762A, logo in assets/. The user liked Variant A's light warm "paper" look: use a warm paper background (#f6f3ec-ish) with an
ink hero and the same generous spacing, but Cuby typography. No cursor-following effects of any kind (the user had them removed
from the main site). Plain HTML/CSS/JS, no CDN, no build step required at deploy (a small committed build script is OK).

## Do
1. Rebuild site/demo/public/studio/index.html (+ studio.css, studio.js, data files) with the structure above, plus:
   a. HERO: headline that sells customization (e.g. "Design your Cuby. Walk it. Change everything."), subtitle, primary
      "Open Cuby Studio", secondary "Start from scratch" (blank build), and the studio-loading status chip from the protocol.
   b. "MAKE IT YOURS" section (right after the hero): 6 customization cards (Exterior materials, Interior finishes, Furniture,
      Walls and rooms, Time of day, Site and landscaping), each with a real render or an animated mini-demo and a deep link into
      the studio; plus 2-3 live SLIDERS on real renders: (1) a time-of-day slider that cross-fades golden -> day -> dusk stills
      of one view, (2) an exterior-material before/after drag slider (Variant A style, keyboard accessible, input[type=range]
      overlay), (3) an interior finish/style slider if images exist. Use the stills from studio-renders-1 via
      site/demo/public/studio/img/manifest.json when it exists (it is rendering in parallel); until then read the manifest if
      present and otherwise fall back to the current captures (app/assets/landing/*.webp top frames, as in the current page) so
      the page always works. Write all image-dependent UI to be driven by the manifest so new stills drop in without code changes.
   c. START FROM SCRATCH band (full-width, high contrast, near the top third AND repeated before the footer): "Have your own idea?
      Start with a blank lot." Button -> `app/?start=new`; supporting line about drawing walls, rooms, materials and furniture.
   d. HOMES cards with facts: generate site/demo/public/studio/data/homes.json from the real HomeSpecs (script
      tools/site/gen-homes.mjs reading live/src/model/homes; area, beds, baths, levels, tagline) and floor plans as inline SVG per
      home generated from the same specs (rooms with names and dimensions, select a room to see its size, level switcher).
   e. COMPARE + GALLERY + LIGHTBOX as in Variant A (filters, keyboard, swipe on phone, share hash per image).
   f. BACKGROUND PRELOAD exactly per studio-protocol.md: progress chip, instant reveal, Esc/Back/close handling, fallbacks, and
      the qualifying-device rule. Test the page against a stub (studio/_test/fake-app.html implementing the protocol) until the
      real app side merges; the stub must not ship in the deploy (exclude it in tools/site/build-demo.sh).
   g. PERFORMANCE: LCP image preloaded with srcset/sizes, below-the-fold images lazy, total initial transfer < 2.5 MB before the
      preload starts, no layout shift, scripts deferred; the preload starts only after `load` + idle. Respect
      prefers-reduced-motion. Accessible names/roles, focus states, contrast AA, keyboard-operable sliders and lightbox.
   h. PHONE first: 390 px wide layout with sliders usable by touch (no scroll-jacking), sticky bottom CTA ("Open studio" and
      "Start from scratch") on phones.
2. Keep the main site untouched except that its nav keeps the existing link to studio/. Update tools/site/build-demo.sh as needed
   (exclude test stubs; copy data files).
3. SEO/share: title, description, og:image from a hero still, canonical-free, favicon.

## Acceptance
- Playwright screenshots (desktop 1440x900 full page, iPhone 13 full page) of the whole page; look at every section yourself and
  compare against Variant A's captures; sliders actually drag (script the interaction and screenshot mid-drag).
- Protocol test against the stub: progress shown, ready state, instant reveal, Esc closes, fallback when the iframe errors.
- Lighthouse-style numbers via Playwright/CDP where available (LCP, CLS, TBT) or document why not; no console errors; no
  requests to third-party hosts; 0 cursor-follow code.
- Everything works from `file`-independent static hosting at /studio/ (relative paths), and from a local `python3 -m http.server`
  rooted at site/demo/public with the app builds assembled by tools/site/build-demo.sh.
- Report: files added, page weight, screenshots (/tmp/cuby-shots/studio-site-1/*.png).
