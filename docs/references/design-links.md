# Design links study: the ultra-luxury redesign

Written 2026-12-01. Inputs: 17 research crawls (the owner pasted 18 links, `recent.design` twice), and independent second-pass licence checks of four of them
(landdding.com, motionin.design, recent.design, beui.dev). Public pages only, read with curl or a fetch tool. No account was created, nothing was
submitted, no generator was run, and no text of ours was sent to any site. Nothing from any site is bundled by this document: it records ideas, patterns,
measurements and the licence status of the few things we may ship.

Evidence tags used below: **[seen]** observed on a fetched page, **[checked]** re-verified by a second independent pass, **[inferred]** a reasoned guess,
**[ours]** a design decision we are making (not something a site told us). Where a licence is quoted it is quoted word for word with its URL.
Effort sizes are estimates [ours]: S = up to half a day, M = one to two days, L = three to five days, for one coding agent.

Where things live in this repo (read from the tree on 2026-12-01, not from the research):

| Name used below | Path |
| --- | --- |
| App (the configurator) | `live/` (UI in `live/src/ui/`: `App.tsx`, `styles.css`, `configurator.css`, `explore.css`, `sun.css`, `landing.css`, `icons.tsx`, `motion.tsx`, `LoadingScene.tsx`, `Landing.tsx`, `GestureHints.tsx`, `Hotspots.tsx`, `ExteriorPalette.tsx`, `SurfaceMaterials.tsx`, `SunPanel.tsx`) |
| Studio variant app | `studio/` (`studio/src/App.tsx`, `styles.css`; also on Chakra Petch) |
| Website | `site/demo/public/` (`index.html`, `css/site.min.css`, `js/bundle.js`, `fonts/`) |
| Studio landing page | `site/demo/public/studio/` (`index.html`, `studio.css`, `studio.js`) |
| Third-party notices | `THIRD_PARTY_NOTICES.md` (repo root) |

## 0. Corrections and findings that change the plan

1. **The owner's link 2 is a typo.** `landddding.com` (four d's) does not resolve (proxy returned 502 connect_unreachable). The real site is
   `landdding.com` (three d's) [checked]. Use the corrected domain everywhere.
2. **Link 8 and link 11 are the same site** (`recent.design`).
3. **Nine of the eighteen links look like one publisher's network** (links 1 to 6, 15, 17, 18). `modulify.ai/made-in-modulify` lists FontInLogo, Motion,
   Wonderlist, Landdding, Paperanimation and Iconly as built with Modulify; footers cross-link; Landdding's footer has a "More by Azwedo" group (modulify.ai,
   logotouse.com, fontinlogo.com, wonderlist.design, ikonik.modulify.ai and others) [seen]. That they are all one owner is [inferred]. Practical meaning: do not expect nine independent
   viewpoints, and do not spend more time on this cluster.
4. **Only one link gives us code we may ship: beui.dev** (free library, MIT). Every other link is a gallery, a store or a proprietary-licence product.
   Their value is taste, measurements and vocabulary.
5. **The best bundle-safe finds came from following links, not from the links themselves**: OFL fonts (Cormorant Garamond, Geist, Inter) and MIT
   libraries (`lenis`, `motion`), all verified at the upstream package, not at the site that mentioned them [checked].
6. **`motion` is already installed** (`live/package.json`: `"motion": "^14.14.0"`) and the existing `live/src/ui/motion.tsx` already uses
   `useIsPresent` and `useReducedMotion`. We need to retune it, not add a library.
7. **Chakra Petch is the current type** (angular techno face, in `live/src/ui/`, `studio/src/fonts/`, `site/demo/public/fonts/`). It is the opposite of the
   brief and is replaced in task T1.
8. **The interim hide is already committed** (`02434b6`: i dots, info cards and the Views box hidden behind flags such as `SHOW_VIEWS_BOX` in
   `live/src/ui/App.tsx`). The owner wants them removed, so T3 deletes the code and CSS instead of leaving flags.
9. **Landdding's 2026 report argues for saturated single accents** ("electric blue, burnt orange, lime green, saturated pink"). Our champagne accent
   goes the opposite way on purpose (low chroma) [checked: the report does not support a champagne accent; only its beige, gold and cream colour copy
   points warm]. Treat that report as support for "typography does the work" and "glass only in narrow uses", not for accent colour.
10. **No account is worth making.** Every paywall sells reference material or a proprietary licence, none of it bundle-safe (prices in section 5).

## 1. Ranked table of every link

Ranked by usefulness to this redesign. Relevance is 1 to 5 as scored in the research (beui.dev was scored 7 on a 10 scale and is shown as 5).
"Bundle-safe" is about what we could actually ship from or because of that link; "no" means nothing from the site itself may be bundled.

| Rank | Owner # | Link | What it really is | Relevance | Reachable | Action | Bundle-safe | One-line why |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 14 | beui.dev | Free MIT animated React components (Tailwind v4 + `motion`) plus a paid Pro tier | 5 | yes | **use** | yes, free MIT library only (Pro: no) | The only link with code we can port: colour selector, text reveal, before/after slider, presence gate, motion tokens, warm glass values. |
| 2 | 8 and 11 | recent.design | Curated design feed (takes the place of Godly); no terms page | 5 | yes | reference-only | no for the site; the fonts and libraries it led to are yes from npm | Best taste filter and tag vocabulary; led us to Geist, Lenis and Motion. Its robots.txt says `ai-train=no,use=reference`. |
| 3 | 2 (typed landddding.com) | landdding.com | Landing-page gallery, 2,769 entries [seen] | 4 | typed domain dead; corrected domain yes | reference-only | no | Real-estate and luxury tags, warm colour-bucket copy, the 2026 report (type does the work; glass only in narrow uses). Terms: personal and non-commercial only. |
| 4 | 4 | motionin.design | Paid library of AI-prompt specs for animated sections (no code delivered) | 4 | yes (prompts paywalled) | reference-only | no | Best public descriptions of restrained luxury motion: Lens Bloom caption, Iris aperture, Frieze staged reveal, Pantheon selection. |
| 5 | 9 | 60fps.design | Recorded iOS interactions with AI-written breakdowns | 3 | yes (curl) | reference-only | timings only; no assets | A measured colour-picker motion recipe: 0.16 s select, 0.40 s settle, no bounce, reduced motion honoured. |
| 6 | 12 | backgrounds.supply | Proprietary gradient and wallpaper store plus free tools | 3 | yes | reference-only (technique) | assets no; techniques yes | Grain over dark gradients, ambient motion cycle lengths, OKLCH mixing, contrast and scrim rules. Licence bars bundling. |
| 7 | 7 | on.design | Invite-only designer community | 3 | partly (24 posts, then sign-in) | reference-only | no | Hover-only titles, blur-in thumbnails, motion token scale, glass numbers. Its palette is achromatic, so keep structure, not colour. |
| 8 | 10 | footer.design | Footer gallery (about 750 sites); no licence page | 3 | yes | reference-only | no | Tag vocabulary (Elegant, Calm, Monochromatic, Typographic, Small Type) and about 11 real-estate and 21 architecture entries to study by hand. |
| 9 | 6 | fontinlogo.com | Logo-font identification and a free text generator | 3 | yes | reference-only | data no; upstream OFL fonts yes | Confirms OFL serif candidates and gives the thin-stroke legibility warning. No terms page exists. |
| 10 | 3 | modulify.ai/templates | 11 clone-only website templates | 3 | yes; 5 of 11 previews dead or empty | reference-only | no | Only the Cinema Reel and Boutique thumbnails feel luxurious (seen as images only). Terms forbid scraping. |
| 11 | 13 | posts.design | Gallery of brand social posts, plus a blog | 3 | yes (24 results, then sign-in) | reference-only | no | "One thing per frame" rules; one arched-window luxury residence example. Fashion-skewed. |
| 12 | 16 | mobbin.com | Paid library of app screens | 3 | marginal: 4 pages; everything else returned 403 (Vercel bot wall, not bypassed) | reference-only | no | Its public glossary works as a keep-or-delete checklist for the UI diet. Licence and terms pages unread. |
| 13 | 5 | iconly.design | Gallery of third-party app-store icons, no downloads | 2 | yes | skip | no | Not an icon set. Its own UI glyphs are Google Material Symbols, which we can take from upstream (Apache-2.0). |
| 14 | 1 | modulify.ai | AI website builder (SaaS) | 2 | yes | skip | no | Product marketing. One useful blog post on restraint in interior-design sites. Terms forbid scraping. |
| 15 | 15 | wonderlist.design | Paid Figma website templates | 2 | yes | skip | no | Generic template layouts; one cream, arch and serif idea. No licence pages exist. |
| 16 | 18 | paperanimation.ai | Viral-clip generator for creators | 1 | yes | skip | no | Playful and off-brand. One blog post on legible type in motion. |
| 17 | 17 | logotouse.com | Paywalled fictional placeholder logos | 1 | yes | skip | no | Filler marks for mockups; licence forbids replicating the library. |

## 2. The best 10 things to adopt

Each item says what, where it goes, licence status, effort, and the evidence. "Pattern" means we write our own code from an idea or measurement; nothing is
copied.

### 1. An open-licence type pairing, self-hosted: Cormorant Garamond for display, a quiet sans for UI

- **What.** Cormorant Garamond (300 to 500, plus italic) for home names, headings and the wordmark; Geist Sans (variable) for controls and readouts, with
  Inter as plan B. Small tracked caps labels in the sans. Prices, areas and time readouts stay in the sans.
- **Where.** App (`live/src/ui/styles.css`, replaces Chakra Petch at lines 1 and 74), Studio variant app, Website, Studio landing page.
- **Licence.** All OFL-1.1, taken from upstream packages and never from the sites that named them.
  Cormorant Garamond: `@fontsource/cormorant-garamond` 5.3.0 reports `"license": "OFL-1.1"`; google/fonts `ofl/cormorantgaramond/OFL.txt` header
  "Copyright 2015 the Cormorant Project Authors" and "This Font Software is licensed under the SIL Open Font License, Version 1.1."
  (https://github.com/google/fonts/tree/main/ofl/cormorantgaramond) [checked].
  Geist: "Copyright (c) 2023 Vercel, in collaboration with basement.studio. This Font Software is licensed under the SIL Open Font License, Version 1.1."
  (`LICENSE.txt` inside https://registry.npmjs.org/geist/-/geist-1.9.2.tgz) and the upstream name tables say "Copyright 2026 The Geist Project Authors
  (https://github.com/vercel/geist-font)". Ship both notices [checked].
  Inter: "Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter)", OFL 1.1, no Reserved Font Name (`@fontsource/inter` 5.3.0 LICENSE) [checked].
- **Effort.** S.
- **Evidence and cautions.**
  - fontinlogo.com lists Cormorant Garamond as "Refined, airy old-style serif" [seen]; on.design's public CSS carries Cormorant Garamond 300 to 700 [seen].
  - Thin strokes vanish on phones. fontinlogo: "Check your logo at small sizes, because very thin strokes can disappear on a phone screen." Rule [ours]:
    Cormorant only at 20 px and above, never under 16 px on glass.
  - **Geist Serif is demoted to a bench-test candidate.** The checker opened the files: it has a single `ELSH` axis and no weight axis, so "weight 300"
    renders Regular; it is a display face; it lacks ² ³ ½ ¼ ¾ ± ′ ″ ≈ ∞ ↗ ✓ [checked].
  - **Font budget.** `Geist-Variable.woff2` is 69,488 bytes [checked], which alone is about 46 percent of the 150 KB budget set in `tools/agents/ui-luxury-1.md`.
    Measure after Latin subsetting; if it is too heavy, use Inter static Latin 300, 400 and 500, or Instrument Sans (`@fontsource/instrument-sans` is also
    `OFL-1.1`).
  - Use the unicode-range subsets that `@fontsource` publishes rather than subsetting by hand: Marcellus and Playfair Display declare Reserved Font Names, and
    whether Cormorant does was not checked. Do not rename or edit glyphs.
  - Not verified here: glyph coverage of Cormorant for ² ½ ° × and whether the chosen sans has tabular figures. Test before shipping.

### 2. One warm smoked-glass and champagne token layer, with grain

- **What.** A single set of CSS custom properties (section 3.2): warm near-black glass at about 72 percent, 1 px hairlines at 10 percent, one soft shadow,
  ivory ink instead of white, one low-chroma champagne accent used only for hairlines, dots and large type. A light grain over large dark surfaces to stop banding.
- **Where.** App (new `live/src/ui/luxury.css`, already planned by `ui-luxury-1`), Studio variant app, Website, Studio landing page. The builds are separate, so
  the same variables are copied into each.
- **Licence.** None needed: colour values and blur numbers are measurements. Anchors: beUI Warm dark `oklch(19.5% 0.008 70)` (https://beui.dev/themes) and its `.glass` values (https://beui.dev/theme.css; both part of the MIT library),
  motionin.design CSS `#1a1612`, Landdding bucket copy for beige, cream and gold [seen].
- **Effort.** M.
- **Evidence and cautions.**
  - Contrast was computed here (section 3.2). Champagne at the default tone fails as small text on glass over a bright sky, so it is not used for small text.
  - Grain: backgrounds.supply advises light-only grain on deep dark surfaces and a very low amount (their Gradient Lab default is 0.020) [seen]. We write our
    own tile (inline SVG `feTurbulence` data URI works offline, no WASM). Apply it as a static background, never animated, and check GPU cost on a phone.
  - Landdding report on glass: "Glassmorphism as the default UI idiom. Still present in narrow applications (card surfaces, nav overlays); no longer an entire
    visual language." (https://landdding.com/state-of-landing-pages-2026) [checked]. So glass only on the few surfaces that remain.

### 3. The chrome diet: one top pill, one bottom caption, everything else on request

- **What.** One slim top pill (wordmark, home name, menu). One bottom caption with a tiny counter in place of the Views box (the Lens Bloom pattern:
  roman numeral, serif room name, one muted line, a thin double-ring "3/8" counter; arrow keys, swipe or wheel step through rooms). Every other control group
  appears only when summoned and fades after about 4 s of no pointer movement. Cards and tiles show an image only; the name and one action appear on hover or
  focus (on desktop) or after a tap (touch).
- **Delete, do not hide:** the i dots, info cards, tooltips, status dots, badges, chips, steppers, always-on toolbars and the Views box. Keep one colour picker
  popover, the time-of-day slider, hairline dividers and rare toasts. This keep-or-delete list comes from walking Mobbin's public glossary index against our UI [seen].
- **Where.** App (`live/src/ui/App.tsx`, `Hotspots.tsx`, `GestureHints.tsx`, `styles.css`).
- **Licence.** Patterns only. Lens Bloom: "a restrained editorial layer" (https://motionin.design/gallery/lens-bloom). Hover-only reveal: on.design tile
  markup (https://on.design/). Motion terms: "Unlocking a section gives you a license to use it — not ownership of the underlying work."
  (https://motionin.design/terms, section 4), so we never use their spec text or demo imagery.
- **Effort.** M. Depends on item 2 and item 6 tokens. Measure the footprint first (`tools/qa/ui-footprint.cjs` is specified in `ui-luxury-1` but does not exist yet).
- **Evidence and cautions.** The owner's own words: "Remove half the UI". Mobbin's glossary pages were behind a 403; only the one-line blurbs of the index
  were read. The optional replacement for Views is a vertical tick rail (beUI Preview Rail, MIT); do not add it unless stepping by arrow, swipe and the counter
  proves insufficient, because the owner wants less.

### 4. A refined colour picker (spec in 3.7)

- **What.** A row of 5 to 8 named finish swatches (generic evocative names, no brand names) in one small popover or sheet. The selected swatch gets a 1 px
  champagne ring that glides to the new choice; the finish name appears in serif with a tiny tracked-caps caption. A single "Custom" chip morphs into a
  hue and chroma area (OKLCH, muted in the middle, deeper only at the rim) with a tints and shades row. The surface colour tweens, the name changes late.
- **Where.** App (`ExteriorPalette.tsx`, `SurfaceMaterials.tsx`, a new `LuxuryColorWheel.tsx` per `ui-luxury-1`).
- **Licence.** beUI `color-selector` and `color-picker`: MIT, "Copyright (c) 2026 Saurabh Chauhan"; "The components on beui.dev are released under the MIT License.
  You can use, copy, change and ship them in personal and commercial projects, as long as you keep the license notice. The full text is in the LICENSE file on
  GitHub." (https://beui.dev/terms) [checked]. We port the logic to plain CSS (Cuby has no Tailwind) and add the notice. The motion recipe (0.16 s select, 0.40 s settle,
  ease-out, no bounce, caption changes about 330 ms in) comes from the visible comments of a 60fps.design snippet
  (https://60fps.design/snippets/card-3d-turn-color-picker-interaction); that site says "build your own version of a motion", so we copy no code or visuals.
- **Effort.** M to L.
- **Evidence and cautions.**
  - beUI's `lib/color.ts` is HSV, so it helps only with hex and RGB conversion. The OKLCH wheel maths is ours (CSS Color 4; backgrounds.supply explains why
    sRGB mixing goes dull and OKLCH keeps the middle bright [seen]).
  - **Override of a research suggestion:** one report proposed drawing unselected swatches at about 35 percent saturation (the Pantheon idea). We do not do this in
    a colour picker: users compare the colours, so the swatches must stay true. Use the ring and the name only.
  - Drop alpha, the format switcher and the EyeDropper (a Chromium-only browser API we do not need).

### 5. Thin line icons, from our own module

- **What.** Keep `live/src/ui/icons.tsx` (our own hand-drawn set, currently 1.6 px stroke on a 24 px grid) and thin it to 1.25 px, drawn at 18 px, ivory at
  70 percent at rest and champagne when active. Fewer visible icons overall. For any missing glyph, copy the path data from Lucide with its notices.
- **Where.** App, Studio variant app.
- **Licence.** Lucide: "ISC License / Copyright (c) 2026 Lucide Icons and Contributors", plus "The MIT License (MIT) (for the icons listed above) / Copyright (c) 2013-present Cole Bemis"
  for a list of Feather-derived icons (`lucide-react` 1.85.0 LICENSE) [checked]. Both permissive; ship both notices. Fallback set: Material Symbols
  `@material-symbols/svg-100` or `svg-200` 0.49.0, `"license": "Apache-2.0"`; README: "We have made these icons available for you to incorporate into your products
  under the [Apache License Version 2.0]. Feel free to remix and re-share these icons and documentation in your products."
  (https://github.com/google/material-design-icons).
- **Effort.** S.
- **Evidence and cautions.** Not adopted: Ikonik ("50k+ Copyright Free Icons") is an aggregator. Its own page says "Licences belong to their original projects" and
  shows no per-pack licence text (https://ikonik.modulify.ai/packs) [checked]. Do not load Material Symbols as a font from `fonts.googleapis.com`, which is how
  Iconly does it: the app has no runtime network. Phosphor Thin (MIT core repo) was named but its thin weight was not verified in the research.

### 6. A slow motion system with a designed reduced-motion state

- **What.** One token set (section 3.6) shared by the app, website and Studio landing page. Chrome fades take 400 to 700 ms, panels 700 ms, scene changes 600 to 900 ms
  per half, hero text 1100 ms; one expo-out curve; springs that never overshoot; sliders that never rebound; ambient loops of 15 s or longer.
  "Frequency first": repeated actions such as a swatch press stay near-instant (160 ms).
- **Where.** App (`live/src/ui/motion.tsx`, which currently uses `stiffness 340, damping 34` and a `0.24 s` fade), website, Studio landing page.
- **Licence.** Easing curves and durations are generic values. beUI's token file `lib/ease.ts` is part of the MIT library; we only borrow numbers.
- **Effort.** M.
- **Evidence and cautions.**
  - Every site measured is faster than we want: Modulify 0.3 to 0.5 s, the templates 0.35 to 0.6 s, Iconly 0.2 to 0.5 s, on.design 0.15 to 0.38 s, Recent 0.12 to 0.18 s,
    Mobbin 0.15 to 0.3 s, beUI "Under 300ms is the default for interface motion" [seen]. Running about twice as slow for chrome is a deliberate departure [ours].
  - Rule for spring values: damping equal to `2 * sqrt(stiffness * mass)` is critically damped (no overshoot). The existing spring (340, 34, 0.85) is already critical
    (`2 * sqrt(289) = 34`); beUI's text reveal (140, 26, 1.2) is also close to it. Slowing it means lowering stiffness and damping together, for example stiffness 140, mass 1,
    damping 24 [ours].
  - The Black Plus template's overshoot curve `cubic-bezier(.175,.885,.32,1.275)` is the one to avoid [seen].
  - Reduced motion is a designed state, not an afterthought (beUI: "Reduced motion is a designed state"; keep opacity and colour, drop travel, scale and overshoot).
  - Presence gate: beUI's blog explains that an exiting overlay still swallows clicks for the length of its exit and fixes it with `useIsPresent` plus `inert`
    and `pointer-events: none` in the same commit ("Gate interaction on presence, not on open", https://beui.dev/blog/exiting-overlays-still-catch-clicks). Slow fades make
    this bug more visible, so audit every exiting panel after slowing down.

### 7. Scene transitions and loading states that hide the work

- **What.** Room-to-room and home-to-home changes use an aperture or crossfade overlay (Iris pattern): an overlay closes over 600 to 900 ms, the camera or textures
  swap under cover, it opens again; reduced motion falls back to "a slow, gentle crossfade that never flashes to black". Choosing a home card can expand from the card's
  own rectangle to full-bleed (FLIP, about 800 ms) and hand over to the live scene. Loading is a wordmark, a hairline champagne progress line and a tracked-caps line, not a spinner.
  Thumbnails resolve from `blur(10px)` and scale 1.015 once decoded. Skeletons breathe between 0.72 and 0.94 opacity.
- **Where.** App (`LoadingScene.tsx`, `Landing.tsx` handoff), Studio landing page (card to full-bleed).
- **Licence.** Patterns only; each is written by us in CSS or `motion`. Sources: https://motionin.design/gallery/iris, https://motionin.design/gallery/fluid-gallery,
  on.design CSS (https://on.design/_next/static/css/eeecd36f422aa06c.css: blur-in tile, `skeleton-gentle-pulse` opacity .72 to .94).
- **Effort.** M.
- **Evidence and cautions.** The Iris spec itself is paywalled; only the public description was used. Do not copy their wording.

### 8. A longer, quieter Studio landing page

- **What.** One full-bleed render, a very light display serif headline low-left, almost no other text over the image. Navigation of three or four items. A numbered
  plan list with hairline rows and a thumbnail that appears on the hovered row, instead of a card grid. A three-up facts row in large light serif numerals (area, bedrooms, minutes
  to the beach) with a small-caps label under each. An arched mask for hero stills and swatch thumbnails. A day-versus-dusk (or shell-versus-finished) before/after slider.
  One quiet "Enquire" link that stays visible. No carousel, no counters, no rating badges, no urgency banner.
- **Where.** Studio landing page (`site/demo/public/studio/`).
- **Licence.** Layout ideas only. The slider logic is beUI `before-after-slider` (MIT, same notice as item 4); our own renders only, never beUI's Unsplash sample photos.
  Source for the restraint rules: the Modulify blog post "Navigation is stripped to Projects, About, Contact, and Store" and "Fewer navigation items and less on-page copy can
  read as more established, not less finished." (https://modulify.ai/post/best-interior-design-portfolio-websites-2026). We paraphrase, never copy their text.
- **Effort.** L.
- **Evidence and cautions.** Numbered list and 3-column footer from the Milano template (https://milano-template.modulify.website/) and the serif facts row from the
  Travel template preview (https://wonderlist.design/design/travel) are layout observations, not licensed assets; their templates have no licence pages. The arched-window frame
  is from a luxury residence microsite seen in a posts.design video poster (https://posts.design/awwwards-today-s-sotd-goes-to-the-first-2026-08-31.md); build our own `clip-path` arch.
  Optional: scroll-scrubbed hero that scales down into a grid, then copy reveals from below (60fps.design's Apple HomeView description,
  https://60fps.design/appsites/apple-homeview-zoom-scroll-interaction); respect reduced motion by showing the end state.

### 9. A restraint pass on the marketing website, with gentle smooth scroll

- **What.** Cut the nav to three or four items. Audit the playful effects that the minified stylesheet shows: tilt and glare (`js-tilt-glare`), marker-style annotations
  (`rough-annotation`), flip-clock digits (`est__flip`, `tick-flip`) and an animated gradient footer (`foot__granim`). Keep the estimator but let its numbers settle quietly.
  Add `lenis` smooth scroll at a low lerp (about 0.08 to 0.1, duration about 1.2 s), off under reduced motion, and only on website and landing pages.
- **Where.** Website (`site/demo/public/index.html`, `css/site.min.css`, `js/bundle.js`), Studio landing page. Never in the configurator canvas, where the wheel zooms.
- **Licence.** `lenis` 1.3.29: "The MIT License. Copyright (c) 2024 darkroom.engineering. Permission is hereby granted, free of charge, to any person obtaining a copy of this
  software ... to deal in the Software without restriction" (`package/LICENSE`, https://registry.npmjs.org/lenis/-/lenis-1.3.29.tgz) [checked]. No `.wasm` found in the package.
  Do not use GSAP: its licence is a custom Webflow licence that Webflow "may terminate ... and revoke your access in its discretion", not on our allowed list [checked]
  (https://gsap.com/standard-license/).
- **Effort.** M.
- **Evidence and cautions.** Which of those effects are visible on the live site was inferred from selector names in the minified CSS, not from rendering it; open the page by hand
  before deleting. The owner already removed cursor effects from the main site, so do not reintroduce a custom cursor.

### 10. A quiet footer

- **What.** One closing line plus three short columns at most (Homes, Studio, Legal), 11 to 12 px tracked-caps headings at weight 300, a single legal line. A thin champagne
  line drawing of one Cuby home elevation spanning the width, drawn once on first view. Optional small "Los Angeles, local time" detail. Replace the animated gradient footer.
- **Where.** Website, Studio landing page.
- **Licence.** Patterns only. Sources: on.design's whole footer is "About • Hire • Contact • X • Privacy • Terms • Cookies • © 2026 On Design" [seen]; Recent's footer is
  only "© 2026 Sponsor Info" [seen]; the QED footer described as "a seamless pen-and-ink mountain illustration that spans the full width, paired with a minimal off-white layout and
  structured navigation columns" (https://recent.design/i/g5olomu-qed-website-footer); beUI Pro footers (Panorama, Wordmark, local-time) are public previews with locked source
  ("Source code is locked"), so they are pattern references only and nothing from Pro may be copied.
- **Effort.** S to M.
- **Evidence and cautions.** Aesop's footer note on footer.design: "Designing a link-list-style footer to appear as more than an afterthought is challenging. However, the minimalist
  elegance showcased here by Work & Co, in both the footer and the overall site, is worth a visit and study." (https://www.footer.design/sites/aesop). Study 53 West 53,
  Andermatt Real Estate, Provence Creations and Gettys by hand in a browser; do not reproduce any of them.

## 3. Ultra-luxury design-language spec

All numbers are starting points to tune by eye on the real render, then lock. Source tags tell you what is observed and what is our choice.

### 3.1 Principles

1. **One thing per frame.** One focal element per screen state and one thing that moves (posts.design: "choose one thing to show and take the rest out") [seen].
2. **The picture is the interface.** Chrome is small, warm and mostly hidden; the render carries colour.
3. **One accent, never a fill.** Champagne appears as a hairline, an active dot, a ring or a large serif figure. Large surfaces stay smoked glass or bone.
4. **Serif for names and numbers of consequence, quiet sans for everything else.** No bold weights in chrome.
5. **Slow and soft.** Nothing under 300 ms on chrome except direct feedback; no bounce; reduced motion is designed.
6. **Disclose progressively.** Hide on idle; reveal on hover, focus or tap; a touch path for every hover pattern.
7. **Glass in narrow uses only.** A few floating surfaces, not a glass language.
8. **Never imitate.** Take measurements and ideas; no brand marks, layouts, copy or imagery from any reference.

### 3.2 Colour tokens

```css
:root {
  /* Ground and glass: warm smoke, never blue-grey [ours]. Anchors in comments are what the research saw. */
  --smoke-950: #0f0c09;                 /* loading veil, page behind panels */
  --smoke-900: #14110e;                 /* glass tint base. anchors: #1a1612 (motionin.design CSS), beUI Warm dark oklch(19.5% 0.008 70) */
  --smoke-800: #1a1612;                 /* raised surface (value seen on motionin.design CSS) */
  --smoke-700: #241e18;                 /* hover and pressed row */
  --glass-tint: rgb(20 17 14 / 0.72);   /* beUI .glass uses rgb(28 28 28 / 0.55); we are warmer and denser so labels hold over daylight (see contrast) */
  --glass-blur: blur(22px) saturate(115%);   /* seen: blur 22px most common on backgrounds.supply, 24px on on.design, 20px with saturate(160%) on beUI. We use less saturation for restraint */
  --glass-edge: rgb(241 233 216 / 0.10);     /* 1px hairline. seen: 5-8% (beUI), 10% (Iconly), 8-12% (backgrounds.supply) */
  --glass-edge-hot: rgb(205 180 138 / 0.40); /* active or focused hairline */
  --glass-top: inset 0 1px 0 rgb(255 255 255 / 0.06);   /* beUI .glass inset highlight */
  --shadow-float: 0 24px 60px -24px rgb(0 0 0 / 0.45); /* the one shadow in the system (beUI .glass, "Floating panels get the one shadow in the system") */

  /* Ink */
  --ivory: #f1e9d8;                     /* never pure white. Landdding cream bucket is #f5ebd6 */
  --ivory-dim: rgb(241 233 216 / 0.70); /* secondary text. 7.97:1 on smoke-900 */
  --ivory-faint: rgb(241 233 216 / 0.50); /* decoration and disabled only; contrast not computed, do not use for text */

  /* Champagne: the single accent [ours]. Ranges seen: Rolex #b4975a (fontinlogo), DCTR #b9946a, Landdding beige #d9c9ab, Milano bronze #bf8c4e (too orange), Landdding gold #d4a437 (too saturated) */
  --champagne-300: #e6d3b3;             /* text and lines on dark */
  --champagne-500: #cdb48a;             /* default accent: hairlines, dots, rings (same colour as the ~#cdb58a in ui-luxury-1) */
  --champagne-700: #b99a6b;             /* fills and pressed */
  --champagne-line: rgb(205 180 138 / 0.35);

  /* Light surfaces (website, brochure) [ours; values seen on Landdding, motionin.design, logotouse] */
  --bone-100: #f5ebd6;                  /* warm white; Landdding cream bucket */
  --paper: #faf9f5;                     /* motionin.design CSS */
  --ink-on-light: #1c1410;              /* warm ink */
}
```

Contrast, computed here with the WCAG formula (flat blends, which ignore backdrop blur, so they are approximations):

| Pair | Ratio |
| --- | --- |
| ivory on `#14110e` | 15.58 |
| champagne-300 on `#14110e` | 12.84 |
| champagne-500 on `#14110e` | 9.40 |
| champagne-700 on `#14110e` | 7.07 |
| ivory at 70 percent on `#14110e` | 7.97 |
| ivory at 62 percent on `#14110e` | 6.48 |
| Worst case: tint at 0.62 alpha over a bright sky `#e8eef5`: ivory / champagne-300 / champagne-500 | 4.82 / 3.97 / 2.91 |
| Same at 0.72 alpha: ivory / champagne-300 / champagne-500 | 6.78 / 5.59 / 4.09 |
| Light theme: ink on `#f5ebd6` / on `#faf9f5` | 15.33 / 17.23 |
| Light theme: champagne-700 on `#faf9f5` | 2.52 (fails for text) |
| Light theme: a deeper `#8f7447` on `#faf9f5` | 4.19 (large type only) |

Rules that follow [ours]: glass tint alpha at least 0.72, or keep the backdrop `brightness(0.65)` already used by one theme in `live/src/ui/styles.css`, wherever labels sit over daylight
sky; champagne-500 is for hairlines, dots, rings and serif at 24 px and above, never small text on glass over a bright sky; in light mode champagne is a hairline or a fill, never body text. backgrounds.supply's rule
applies: measure text "against the lightest pixel behind it", so test at noon, not dusk. Brand colour stays under about 10 percent of the visible page (a generic rule from the LogoToUse blog).
Optional later: flip the ink tone from sun elevation instead of reading back the canvas (the adaptive idea from motionin.design Isle). Do not copy Isle's refractive lens: it is Chromium-only SVG displacement or a WebGL compositor and a second per-frame GPU cost.

Grain [ours, from backgrounds.supply guidance]: light-only noise at 3 to 6 percent opacity over large dark panels, the hero gradient and any vignette; never over text; static.

### 3.3 Type

| Role | Family | Size and weight | Notes |
| --- | --- | --- | --- |
| Hero and display | Cormorant Garamond | `clamp(40px, 6vw, 88px)`, 300 to 400, tracking -0.01em, line height 1.05 [ours] | Light weights only at display sizes. Italic for numerals and captions. |
| Home and room names | Cormorant Garamond | 24 to 32 px, 400 | Never below 20 px; never below 16 px on glass. |
| UI text | Geist Sans (or Inter) | 13 px on 20, 400 | beUI scale for reference: body 14/20, caption 12/16, micro 11/16, controls 32 / 40 / 48 px. |
| Labels | same sans, uppercase | `label-s` 10 px at 0.28em; `label-m` 11 px at 0.20em; `label-l` 12 px at 0.16em; weight 400 to 500; ivory-dim | Tracking of 0.14em to 0.4em was seen on Cinema Reel, Aperture, Atelier and Milano. |
| Numbers and readouts | sans | tabular figures | Milano uses tabular numerals for prices [seen]. Verify the sans has `tnum`. |

Italic serif for room indexes such as "01 / 05" and a lowercase "Cuby" wordmark with a tiny tracked-caps descriptor under it (seen on the Boutique and Odd Ritual references) [seen as images].
Tighten headline tracking by a few percent (posts.design brand page uses about -4.5 to -5.5 percent on its sans headline) [seen]; for a light serif, start at -1 percent.

Fallback stack [ours]: `'Cormorant Garamond', 'Iowan Old Style', Georgia, serif` and `'Geist', Inter, system-ui, sans-serif`. Self-hosted woff2 only; no request to a font CDN.

### 3.4 Spacing, radii, borders, glass

- **Grid.** 4 px base; steps 4, 8, 12, 16, 24, 32, 48, 72, 112. Between major website sections 96 to 128 px on desktop (a generic LogoToUse guideline).
- **Hit targets.** At least 44 px; the visible dot or icon can be smaller (beUI colour selector: 44 px target, 20 px dot) [seen].
- **Radii.** Panel 16 px, inner row 8 px (beUI concentric rule: panel 16 minus 8 px padding gives an 8 px row), image tiles and swatch squares 4 px (Milano frosted tiles use 4 px
  and read more architectural than pills), circles for colour swatches, pills only for chips and the single ghost action per screen [ours].
- **Borders.** 1 px hairlines at 6 to 12 percent; cards are border-only; 2 px champagne focus ring with 2 px offset (Milano) [seen].
- **Glass.** The recipe is in 3.2. Fewer, larger panels beat many small ones.

### 3.5 Icons

Our own `icons.tsx` set at 1.25 px stroke, 18 px, `currentColor`, round caps and joins, no fills, no sparkle glyphs. Ivory at 70 percent at rest, champagne when active. Add Lucide
path data (ISC plus MIT) only for missing glyphs, with notices. At most about ten icons on screen at once.

### 3.6 Motion

```css
:root {
  --ease-out:    cubic-bezier(.16, 1, .3, 1);     /* seen on motionin.design, Iconly, Recent, beUI (EASE_OUT), LogoToUse; near-twins: (.22,1,.36,1) on Milano, Aperture, Modulify, backgrounds.supply; (.19,1,.22,1) on Mobbin */
  --ease-in-out: cubic-bezier(.77, 0, .175, 1);   /* beUI EASE_IN_OUT: wipes, aperture */
  --ease-sheet:  cubic-bezier(.32, .72, 0, 1);    /* beUI EASE_DRAWER: bottom sheet */

  --dur-press:  160ms;   /* direct feedback only; the 60fps colour-picker snippet uses 0.16 s */
  --dur-hover:  400ms;
  --dur-fade:   500ms;
  --dur-panel:  700ms;
  --dur-scene:  800ms;   /* each half of an aperture or crossfade: 600 to 900 */
  --dur-hero:  1100ms;
  --stagger:    120ms;   /* 120 to 180 ms between lines (Frieze); words 60 to 90 ms (posts.design, beUI .09 s) */
  --ambient-cycle: 20s;  /* backgrounds.supply: 15 s or more reads as ambient; 12 s or slower is ambient */
}
```

All durations above are [ours] and deliberately about twice the observed ones (section 2, item 6).

- **Springs.** Critically damped, no overshoot: damping = `2 * sqrt(stiffness * mass)`. Selection ring: stiffness 140, mass 1, damping 24. Handles that follow a pointer never rebound
  (beUI SPRING_GLIDE: 700 / 50 / 0.5). Text reveal: stiffness 140, damping 26, mass 1.2, stagger 0.09 s, start blur 12 px, start offset 40 percent of line height, plays once
  (beUI defaults; its source comment reads "Slower and heavier than the UI springs on purpose") [checked].
- **Choreography.** Staged second beat: the picture first, then index, hairline, serif name and one-liner each rising about 8 px and de-blurring from `blur(6px)` over 700 ms (Frieze).
  A hairline draws with `scaleX` before the title and may light the ring on contact (Lens Bloom). Words rise about a third of their size while fading.
- **Idle.** Chrome fades to nearly nothing after about 4 s without pointer movement and returns softly on touch or move [ours; same as `ui-luxury-1`].
- **Reduced motion.** Keep opacity and colour; remove travel, scale, parallax, ambient loops and overshoot; aperture becomes a slow crossfade.
- **Never.** Bounce, springs on chrome, shorter-than-300 ms fades on panels, simultaneous title, subtitle and background changes ("Let one event lead into the next", paperanimation.ai blog).

### 3.7 Colour picker spec

1. **Entry.** A single swatch chip in the chrome. Tapping it opens one small glass popover (a bottom sheet on a phone, collapsed to a thin handle).
2. **Row.** 5 to 8 curated, named swatches for the selected surface; optionally grouped in 5 to 8 named families (Bone, Sand, Clay, Smoke, Ink) with 4 to 5 swatches each, as Landdding
   and Iconly group by dominant colour [seen]. Swatch dot 18 to 20 px inside a 44 px target; native radio group with a label per swatch.
3. **Selection.** 1 px champagne ring with a 3 px gap, sliding between swatches (about 500 ms, critically damped, no hop required). Finish name in serif at 20 to 24 px, a tiny
   tracked-caps caption under it (material, finish). Swatches stay true colour; they are never desaturated.
4. **Applying.** Colour or uniform tween of 300 to 450 ms; the name crossfades late in the tween (the 60fps recipe changes the caption about 330 ms into a 400 ms settle).
   No shader recompiles, as required by `ui-luxury-1`.
5. **Custom.** A "Custom" chip morphs into a hue and chroma area in OKLCH (muted across most of the radius, deeper colours only at the rim, as specified in `ui-luxury-1`) with a row
   of tints and shades in OKLCH lightness steps. No alpha, no format switcher, no EyeDropper.
6. **Finishes** (matte, limewash, Venetian plaster, stucco, natural stain) stay a separate quiet control, as in `ui-luxury-1`.
7. **Keyboard and reduced motion.** Arrow keys move the ring; reduced motion jumps the ring instead of gliding it.

### 3.8 Empty states and loading

- **Loading screen.** Wordmark (italic serif "Cuby" with a tiny descriptor), one hairline champagne progress line that draws left to right, "Preparing your home" in tracked caps with a
  very low-contrast shimmer on a 2.5 s loop (beUI Text Shimmer is a 2.5 s linear loop) [seen]. No spinner.
- **Thumbnails and cards.** Start at opacity 0, `blur(10px)`, scale 1.015; settle on decode over 700 ms (on.design does this in 0.38 s) [seen].
- **Skeletons.** Breathing opacity 0.72 to 0.94, no sweeping shimmer (on.design `skeleton-gentle-pulse`) [seen].
- **Empty states.** One serif line, one tracked-caps hint, one ghost action, optionally an arched frame; no illustration [ours].
- **Hints.** One 10 to 11 px tracked-caps line at the bottom edge ("DRAG TO LOOK AROUND", "TAP A MATERIAL TO CHANGE IT") that fades after the first interaction, instead of tooltips or
  info cards (the Boutique reference does this with "CLICK A LOOK TO MAGNIFY") [seen as an image].
- **Ken Burns on landing stills.** About 14 percent zoom with a small drift (on.design keyframe: scale 1 to 1.14 with translate(-3%,-2%); its duration was not seen), 20 s or longer [duration ours].

### 3.9 What to avoid

- Bouncy easing or overshoot (Black Plus template curve), spring chrome, and anything snappier than 300 ms on panels.
- Glass everywhere; a refractive "liquid glass" lens (Chromium-only effect, per-frame GPU cost); stacked blurs.
- Saturated or neon accents, purple, multi-colour gradients, pure white, pure black, cool blue-grey glass.
- Bold weights in chrome; thin serif under 16 to 20 px; Cormorant for small UI text.
- i dots, info cards, tooltips, status dots, badges, chips, steppers, always-on toolbars, a Views box.
- Custom cursors or any cursor-follow effect (already removed by the owner); hover-only interactions with no touch path.
- Urgency banners, counters, rating badges, price-card walls, carousels, stacked trust badges, multi-column link-farm footers.
- Interface sounds (beUI Sounds is MIT and works offline, but it adds behaviour while the owner wants less).
- GSAP (licence), Canvas UI (licence), anything that loads a font, script or image from a CDN at runtime, a second WebGL context beside three.js in the configurator, Lenis in the configurator.
- Copying any reference's layout, copy, imagery, colours as a set, marks or fonts files.

### 3.10 Vocabulary for briefing coding agents

Recent's tag set gives precise words: Style: Minimal, Clean, Typographic, Large Type, Editorial, Big Background Image, Soft UI, Textured. Colour: Muted, Earthy, Dark, Monochrome.
Interaction: Transitions, Microinteraction, Page Transition. Footer.design adds Elegant, Calm, Monochromatic, Small Type. A brief can say "muted, earthy, big background image, large light serif,
hairline soft UI, slow page transitions" instead of "make it luxury". Write briefs in our own words: do not paste text from reference sites into agent prompts (Motion's card descriptions read
like the paid spec; 60fps forbids using its content to train or evaluate models; Recent's robots.txt says `ai-train=no`).

## 4. Follow-up engineering tasks, ready to hand to coding agents

Suggested worker follows `docs/NIGHT-PLAN.md` (Codex/GPT for implementation, OpenCode/DeepSeek for small UI and text jobs, Gemini as art-director reviewer on screenshots) [suggestion]. Each task runs
in its own worktree under the rules of `tools/agents/COMMON.md`, and extends or supersedes the matching parts of `tools/agents/ui-luxury-1.md` so the two do not collide. Order: T1 and T2 first, then T6,
then T3 to T5 and T7 to T8, then T9 to T11, T12 last.

| # | Title | Worker | Effort |
| --- | --- | --- | --- |
| T1 | Replace Chakra Petch with the OFL pairing | OpenCode | S |
| T2 | Warm smoked-glass and champagne token layer | Codex | M |
| T3 | Finish the chrome diet (delete, do not hide) | Codex | M |
| T4 | Idle fade and the quiet hint line | OpenCode | S |
| T5 | Refined colour picker | Codex | M to L |
| T6 | Slow motion system and presence-gate audit | Codex | M |
| T7 | Thin line icons | OpenCode | S |
| T8 | Scene transitions and loading states | Codex | M |
| T9 | Studio landing page, editorial rebuild | Codex | L |
| T10 | Website restraint pass and smooth scroll | Codex | M |
| T11 | Quiet footer | OpenCode | S to M |
| T12 | Third-party notices and no-network guards | OpenCode | S |
| T13 | Art-direction review rubric | Gemini | S |
| T14 | Optional: warm ambient hero background | Codex | M |

### T1. Replace Chakra Petch with the OFL pairing
**Brief.** Install `@fontsource/cormorant-garamond` (300, 400, 500, plus 400 italic) and Geist Sans (either `@fontsource/geist`, whose npm metadata reports `OFL-1.1`, after confirming it is the sans, or the `geist` package's `Geist-Variable.woff2` only; fall back to Inter static 300, 400, 500 if the payload is too large) and import the Latin
subsets so Vite bundles them as local files. Define `--font-serif` and `--font-sans`, replace every Chakra Petch use including `.brand-word`, delete the Chakra Petch woff2 files and licence texts once nothing references them,
and report the total font payload against the 150 KB budget. Do not use any `next` helper from the `geist` package and do not add a font CDN link. Check glyphs for ² ½ ° × and tabular figures.
**Files.** `live/src/ui/styles.css` (lines 1 and 74), `live/src/ui/chakra-petch-*.woff2`, `studio/src/styles.css`, `studio/src/fonts/`, `studio/public/fonts/Chakra-Petch-LICENSE.txt`, `site/demo/public/fonts/` (including `OFL-chakra-petch.txt`),
`site/demo/public/css/site.min.css` (minified: find its source first), `site/demo/public/studio/studio.css`, `live/package.json`, `THIRD_PARTY_NOTICES.md`.

### T2. Warm smoked-glass and champagne token layer
**Brief.** Create `live/src/ui/luxury.css` with the tokens of section 3.2 (colour, glass, edge, shadow, grain, radii, spacing) and swap the cold glass variables in `styles.css` (the `--glass*` blocks near lines 4 to 19, 55 to 59 and 751 to 754)
to them. Add the static grain tile as an inline SVG data URI used only on large panels. Verify the contrast table on the real UI at noon time-of-day with Gemini screenshots, and raise glass alpha where a label falls under 4.5:1. Keep tokens reusable by `StylePicker.tsx`
without touching its logic. Copy the same variables into the studio, website and studio-landing stylesheets.
**Files.** `live/src/ui/luxury.css` (new), `styles.css`, `configurator.css`, `explore.css`, `sun.css`, `landing.css`, `presentation.css`, `studio/src/styles.css`, `site/demo/public/studio/studio.css`, `site/demo/public/css/site.min.css` (or its source).

### T3. Finish the chrome diet (delete, do not hide)
**Brief.** First write `tools/qa/ui-footprint.cjs` (specified in `ui-luxury-1`, not yet present) and record BEFORE numbers for Exterior, Walk in, Plan, Design, Tour and Present on 390x844 and 1440x900. Then delete the hotspot dots, info cards, the Views box and
their CSS and the interim flags (`SHOW_VIEWS_BOX` and the hotspot switch near line 44 of `App.tsx`), remove tooltips, status dots, badges, chips and steppers, and rebuild the chrome as one slim top pill and one bottom caption with a thin double-ring counter ("3/8") for room stepping by arrow key,
swipe or wheel. Every function stays within two taps. Report AFTER numbers; the covered area must be at most half of BEFORE in every mode.
**Files.** `live/src/ui/App.tsx`, `Hotspots.tsx`, `live/src/model/hotspots.ts` (and its test), `GestureHints.tsx`, `styles.css`, `configurator.css`, `explore.css`, `tools/qa/ui-footprint.cjs` (new), `tools/qa-journey.cjs`.

### T4. Idle fade and the quiet hint line
**Brief.** Fade the remaining chrome to about zero after 4 s without pointer or touch, bring it back on move or tap, and make the hide gate pointer events and focus (`inert` while hidden, no trapped clicks on the canvas). Replace `GestureHints.tsx` with one 10 to 11 px
tracked-caps line at the bottom edge that fades after the first interaction and never returns in the same session. Respect reduced motion. Add a test for the idle timer.
**Files.** `live/src/ui/GestureHints.tsx`, `App.tsx`, `styles.css`, `live/src/ui/motion.tsx`, a new test file.

### T5. Refined colour picker
**Brief.** Implement section 3.7: a named swatch row (5 to 8), a 1 px champagne ring that glides to the selection, serif finish name with a tracked-caps caption, a "Custom" chip that morphs into the OKLCH area from `ui-luxury-1` (muted centre, deeper colours only at the rim, with tests for the chroma curve, gamut mapping and round-trips),
and a tints and shades row. Apply the colour as a uniform or colour tween of 300 to 450 ms with no shader recompiles; undo and redo; saved in the home state and share link as already specified. Port beUI `color-selector` logic to plain CSS and `motion` (MIT; keep its notice), and use beUI `color.ts` only for hex and RGB conversion. Do not desaturate unselected swatches. No alpha, format switcher or EyeDropper.
**Files.** `live/src/ui/LuxuryColorWheel.tsx` (new), a new colour-math module and test, `ExteriorPalette.tsx`, `SurfaceMaterials.tsx`, `parts.tsx`, `styles.css`, `THIRD_PARTY_NOTICES.md`.

### T6. Slow motion system and presence-gate audit
**Brief.** Add `--ease-*` and `--dur-*` tokens (section 3.6) and matching TypeScript constants, retune `live/src/ui/motion.tsx` (the current `spring` is stiffness 340, damping 34, mass 0.85 and `fade` is 0.24 s) to critically damped slower values, replace ad hoc durations across the UI CSS with the tokens, and add a designed reduced-motion state.
Audit every exiting panel and overlay so it becomes `inert` and `pointer-events: none` in the same commit that its exit starts (beUI's presence-gate pattern; our `PanelSurface` already imports `useIsPresent`, so find the gaps). Update `motion.test.ts`.
**Files.** `live/src/ui/motion.tsx`, `motion.test.ts`, `styles.css`, `configurator.css`, `explore.css`, `sun.css`, `landing.css`, `LoadingScene.tsx`, `Landing.tsx`, `App.tsx`.

### T7. Thin line icons
**Brief.** Change `icons.tsx` from `strokeWidth` 1.6 to 1.25 at an 18 px default, check legibility at 44 px targets and on a phone, drop icons that no longer appear after T3, and add any missing glyph by copying Lucide path data (ISC plus MIT) with notices. Do not add `lucide-react` or an icon font. Keep colour on `currentColor`.
**Files.** `live/src/ui/icons.tsx`, `studio/src/App.tsx` (if it has its own icons), `THIRD_PARTY_NOTICES.md`.

### T8. Scene transitions and loading states
**Brief.** Build an aperture or crossfade overlay (CSS `clip-path` or radial mask, 600 to 900 ms per half, `--ease-in-out`) for room-to-room and home-to-home changes, with a slow crossfade under reduced motion. Rebuild `LoadingScene.tsx` as wordmark plus a hairline champagne progress line plus a tracked-caps line, with no spinner. Add blur-in thumbnail reveal and breathing
skeletons. Where a home card opens the configurator, try a FLIP expand from the card rectangle to full-bleed and fade the caption in last. Frame time and draw calls must not change.
**Files.** `live/src/ui/LoadingScene.tsx`, `Landing.tsx`, `landing.css`, `motion.tsx`, `styles.css`.

### T9. Studio landing page, editorial rebuild
**Brief.** Rebuild `site/demo/public/studio/` per section 2, item 8: full-bleed hero render with a light serif headline low-left, three or four nav items, a numbered plan list with hairline rows and a hover thumbnail, a three-up serif facts row, arched masks, a day-versus-dusk before/after slider (port beUI `before-after-slider` logic, MIT, our own renders only), one quiet persistent "Enquire" link, one call to action, nothing else. Reuse
the existing `img/` renders. Reduced motion shows end states. No carousels, counters, badges or banners. Lazy-load heavy media and keep the existing preload scripts working.
**Files.** `site/demo/public/studio/index.html`, `studio.css`, `studio.js`, `studio-media.js`, `studio-preload.js`, `data/homes.json`.

### T10. Website restraint pass and smooth scroll
**Brief.** Cut the website nav to three or four items, audit and remove the playful effects (tilt and glare, marker annotations, flip-clock digits, animated gradient footer) after viewing the live page, keep the estimator but settle its numbers quietly, apply the tokens and fonts, and add `lenis` 1.3.29 (MIT) at low lerp, off under reduced motion, website and landing only. Section spacing 96 to 128 px on desktop. Locate the source of the minified CSS and JS before editing.
**Files.** `site/demo/public/index.html`, `css/site.min.css`, `js/bundle.js`, `THIRD_PARTY_NOTICES.md`.

### T11. Quiet footer
**Brief.** Replace the footer with one closing line, at most three short columns (Homes, Studio, Legal) with 11 to 12 px tracked-caps headings, one legal line, and a thin champagne SVG line drawing of one Cuby home elevation that draws once on first view. Optional local-time detail. No animated gradient. Same component for the website and the studio landing page.
**Files.** `site/demo/public/index.html`, `site/demo/public/studio/index.html`, `css/site.min.css`, `studio/studio.css`.

### T12. Third-party notices and no-network guards
**Brief.** Add entries to `THIRD_PARTY_NOTICES.md` for every package and font added by T1 to T11 with the exact licence text or notice: OFL for Cormorant Garamond and Geist (both notices) or Inter; MIT for beUI (Copyright (c) 2026 Saurabh Chauhan), `lenis` (Copyright (c) 2024 darkroom.engineering) and `motion` (Copyright (c) 2024 Motion B.V.);
ISC plus MIT for Lucide path data if used; Apache-2.0 plus NOTICE for any Paper Shaders use. Add a QA script that fails if the production build of the app, website or studio landing page contains `fonts.googleapis.com`, `fonts.gstatic.com`, a remote `<script>` or stylesheet, or a `.wasm` file introduced by these tasks (the existing dev-time tools in the notices are out of scope).
**Files.** `THIRD_PARTY_NOTICES.md`, a new script under `tools/qa/`, `live/package.json`.

### T13. Art-direction review rubric
**Brief.** Write a one-page rubric for the screenshot reviewer from sections 3.1, 3.2 and 3.9: counts of visible controls per mode, label contrast over bright sky, accent area under about 10 percent, no bold weights in chrome, no overshoot, serif sizes, touch path for every hover pattern. Include the vocabulary of section 3.10. Agents paraphrase in their own words and never paste text from reference sites.
**Files.** `tools/agents/ui-review-rubric.md` (new).

### T14. Optional: warm ambient hero background
**Brief.** Only if the owner wants motion behind the website or studio-landing hero. A small fragment shader of three or four warm blobs (champagne, bronze, smoked umber) domain-warped by simplex noise at a very low flow speed plus about 2 percent grain, DPR capped, paused off-screen and when the tab is hidden, with a static CSS gradient fallback for reduced motion and low-power devices. Write it ourselves in three.js, or use `@paper-design/shaders-react` (Apache-2.0, NOTICE file required; keep image inputs local because two of its shaders call `fetch()` on `blob:` URLs). Never in the configurator canvas.
**Files.** a new component under `site/demo/public/js/` or `site/demo/public/studio/`, `THIRD_PARTY_NOTICES.md`.

## 5. Links not worth our time, and what not to adopt

**Skip these links.**

- **modulify.ai (1).** An AI site-builder product. Nothing there is a UI kit or asset pack. Its terms say users must not "Scrape or reverse-engineer the platform in any form." (https://modulify.ai/legal/terms).
  The free templates (link 3) are clone-only, look like Webflow ports with no stated reuse licence (inferred from a page title reading "Webflow Ecommerce website template | Vancouver Plus"), and five of eleven previews are dead.
- **iconly.design (5).** A gallery of other companies' app icons. Its content policy: "Iconly does not sell, license, or distribute the icons themselves", and its FAQ: "No. Iconly is an inspiration library, not an asset pack." Cuby needs no app icons.
- **wonderlist.design (15).** Paid Figma templates ($329, $599, $999), no licence or terms page (every legal path returned 404), only generic layouts. The claim "All MIT licensed images and fonts" is unverifiable behind the paywall.
- **paperanimation.ai (18).** A meme and hook generator. Its terms prohibit "Attempt to reverse-engineer, scrape, or abuse the platform" and grant nothing for its textures or files.
- **logotouse.com (17).** Fictional filler logos. "Logos cannot be sold without significant modification" and "Compiling logos from Logo to Use to replicate a similar or competing service" are forbidden. Using one would make the product look like a mockup.

**Use sparingly.** mobbin.com (paid, licence unread, app-centric), posts.design (fashion-skewed), footer.design (about 11 real-estate and 21 architecture entries, mostly mass-market), backgrounds.supply (neon and saturated; licence bans bundling), 60fps.design (iOS only; its terms forbid
bulk copying, scripted reading outside an AI tool you use for your own work, re-hosting, and using it to train or evaluate models). Read them by hand in a browser when a designer needs a visual; do not script them.

**Do not buy.** The Motion library ($9 per month, $99 lifetime founding rate, per-person licence, prompts only), 60fps PRO ($15 per month or $150 per year) and its MCP ($29 per month), Mobbin Pro ($10 per month billed $120 yearly), Wonderlist, backgrounds.supply ($49), LogoToUse Pro,
Iconly Pro ($39 per year), beUI Pro (Lifetime $179). None delivers an asset we may bundle. Motion's terms also forbid "sharing the prompts or spec files themselves — publicly or privately, in whole or in part"; whether pasting a spec into a third-party model counts as sharing is unresolved, which is a further reason not to.

**Do not adopt, with reasons.**

| Thing | Why not |
| --- | --- |
| GSAP | Custom Webflow licence ("may terminate ... in its discretion"), outside MIT, Apache-2.0, BSD, ISC, OFL, CC0 [checked]. Use CSS and `motion`. |
| Canvas UI | "MIT + Commons Clause" and needs Chrome 157 or newer for its html-in-canvas parts [checked]. |
| Magic UI | MIT for the free components [checked], but Tailwind and shadcn source and flashy effects; low priority. Its Pro area is separate. |
| Ikonik "copyright free" icons | An aggregator of 44 projects with mixed upstream licences [checked]. |
| Material Symbols loaded from Google Fonts | Needs runtime network. Use the Apache-2.0 SVGs at build time if at all. |
| Geist Serif as the main serif | No weight axis, display-only, glyph gaps [checked]. |
| Refractive liquid-glass lens (motionin.design Isle) | Chromium-only SVG displacement or a second WebGL compositor; per-frame GPU cost; wrong register for restrained smoked glass. |
| Template, screenshot, thumbnail, wallpaper, logo and demo-photo assets from every reviewed site | All third-party or proprietary; terms quoted above. |

## 6. Confidence and open items

- **Not seen:** the Atelier template (unreachable), four other Modulify template previews (404), Mobbin beyond four pages (403 bot wall, deliberately not bypassed), motionin.design prompts and specs (paywalled), 60fps full snippets (PRO), on.design posts past the first 24 (invite-only).
- **Not verified:** Reserved Font Name status of Cormorant Garamond; Cormorant glyph coverage; tabular figures in the chosen sans; whether `@fontsource/geist` contains the sans and how large its Latin files are (T1 says to fall back to Inter if too heavy); Phosphor Thin; the per-item source scan of the beUI library covers 15 components, not all 197 pages (the
  checker scanned `color-selector`, `color-picker`, `text-reveal`, `text-shimmer`, `preview-rail`, `range-slider-ruler`, `before-after-slider`, `morphing-lightbox`, `bottom-sheet`, `shader-background`, `number-ticker`, `scroll-reveal`, `smooth-scroll`, `scroll-progress`, `parallax`: no `fetch(`, `XMLHttpRequest`, WebAssembly or remote fonts; only remote URLs were demo images in preview files).
- **Peer dependency:** `motion` 14.14.0 declares `react ^18 || ^19` and is already in `live/package.json` [checked]; beUI components were written for an older `motion` (repo `package.json` lists `^12`), so retest each port.
- **Compatibility:** beUI components use Tailwind v4, shadcn and a `cn()` helper; Cuby has none of them, so every port is a rewrite of classes into plain CSS with the logic kept.
- **Dates and prices:** pages read were current on 2026-12-01 and several carry dates up to December 2026 (for example Motion's "$149 after Sunday, December 6"). Prices may have moved.
- **Licence texts are not legal advice.** The quotes are what the pages and packages say. The MIT, ISC, Apache-2.0 and OFL notices must be shipped with each copy.

## Appendix: what we may ship, and the notice each needs

| Item | Licence | Notice to ship | Source |
| --- | --- | --- | --- |
| Cormorant Garamond | OFL-1.1 | "Copyright 2015 the Cormorant Project Authors" and the OFL text | https://github.com/google/fonts/tree/main/ofl/cormorantgaramond |
| Geist Sans (and Serif if used) | OFL-1.1 | "Copyright (c) 2023 Vercel, in collaboration with basement.studio" and "Copyright 2026 The Geist Project Authors", plus the OFL text | https://registry.npmjs.org/geist/-/geist-1.9.2.tgz |
| Inter | OFL-1.1 | "Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter)" | `@fontsource/inter` 5.3.0 |
| beUI free components (ported logic, tokens) | MIT | "MIT License / Copyright (c) 2026 Saurabh Chauhan" and the MIT permission text | https://raw.githubusercontent.com/starc007/ui-components/main/LICENSE |
| `lenis` 1.3.29 | MIT | "Copyright (c) 2024 darkroom.engineering" | https://registry.npmjs.org/lenis/-/lenis-1.3.29.tgz |
| `motion` 14.14.0 (already installed) | MIT | "Copyright (c) 2024 Motion B.V." (depends on `framer-motion` MIT "Copyright (c) 2018 Framer B.V.", `motion-dom`, `motion-utils` MIT, `tslib` 0BSD) | https://registry.npmjs.org/motion/-/motion-14.14.0.tgz |
| Lucide path data (only if copied) | ISC plus MIT | "ISC License / Copyright (c) 2026 Lucide Icons and Contributors" and "The MIT License (MIT) ... Copyright (c) 2013-present Cole Bemis" | `lucide-react` 1.85.0 LICENSE |
| Material Symbols SVG (fallback only) | Apache-2.0 | Apache-2.0 LICENSE and attribution | https://github.com/google/material-design-icons |
| `@paper-design/shaders` (optional, T14) | Apache-2.0 | LICENSE plus NOTICE ("Paper Shaders / Copyright 2026 Paper") | npm `@paper-design/shaders` |

Everything else in this document is an idea, a pattern or a measurement.
