TASK=ui-luxury-1. Read tools/agents/COMMON.md first.

## Owner's words (phone screenshot: /tmp/cuby-shots/ui-luxury-1/input/phone-exterior-before.jpg, Canyon Modern exterior, v51)
"Nope, remove floating UI bits from the models and make the UI take up half the space. Make the material picker for colours of walls, exterior and interior,
have a colour wheel with material texture, with most of the surface area being hues and only the edges able to reach saturated colours, so it doesn't look
weird rainbow and is more sensible. Luxury home colours. Make it feel ultra luxury home style."
In the screenshot: two translucent circular "i" hotspot markers float over the house, a stack of controls covers a large part of the screen (top bar row, walls
up / cutaway / walls down + Edit interior row, view chips row, Views/prev/next/play/Rooms/Present row, bottom five-tab bar).

## Do
1. FLOATING UI OFF THE MODELS. Hotspot markers (ui/Hotspots.tsx, model/hotspots.ts) must not float over the home by default: off by default in every mode and in
   photo mode, screenshots, embeds and Present mode. One small "Points of interest" toggle (icon only, in the Views group or More menu) reveals them as small
   quiet pins (no big translucent disc), they fade out after 6 s of no interaction, and they never block taps on the model. Audit every other in-scene overlay
   (room-name chip, plan labels, gesture hints, tooltips, info bubbles, dimension labels, status toasts): each must be off by default or auto-hide within a few
   seconds, never sit on top of the model while the user is just looking at it, and never overlap each other. List what you changed in docs/ui-audit.md.
2. HALF THE SPACE. Measure first: write tools/qa/ui-footprint.cjs that loads each mode (Exterior, Walk in, Plan, Design open, Tour, Present) on phone
   390x844 and desktop 1440x900 and reports the percentage of the viewport covered by UI chrome (union of visible UI element boxes over the canvas). Record
   the BEFORE numbers. Then redesign the chrome to cut the covered area to at most HALF of the before number in every mode (phone portrait first):
   one slim top line (home switcher, time-of-day, more), one compact bottom bar with five thin-line icons and a label only on the active tab, views and rooms in
   a single swipeable chip row that appears only when asked (Views icon), wall-mode (walls up/cutaway/down) and Edit interior moved into Design/More or shown as a
   small segmented control only in modes where they apply, no duplicated controls, controls auto-dim after 4 s idle and return on touch, a hide-all toggle and the
   existing Present mode. Keep every function reachable in at most two taps. Respect safe areas and landscape. Report AFTER numbers.
3. LUXURY COLOUR WHEEL for wall and surface colour (replace the current colour choosers for walls; keep material ball pickers for finishes where they are
   not colours). Exterior targets: siding, stucco, trim, fascia, doors, roof. Interior targets: walls, ceiling, trim, cabinetry, feature wall. Component
   ui/LuxuryColorWheel.tsx (plus a pure colour-math module with tests):
   - Perceptual colour (OKLCH). Angle = hue, radius = chroma, with a steep curve: the inner and middle 80 percent of the radius stay muted (chroma cap about
     0.045: warm whites, bone, oat, limewash, travertine, greige, mushroom, stone, putty, soft clays and sages), only the outer ring (about 12 percent of the
     radius) opens up to deeper luxury colours (forest, olive, oxblood, aubergine, ink navy, terracotta, deep charcoal-green), gamut-mapped, never neon and
     never a rainbow. A separate lightness arc or bar (with a texture preview) sets value; the default lightness follows the chosen surface.
   - MATERIAL TEXTURE. The wheel and its swatches are rendered as paint-fan-deck chips with real surface grain (limewash brushing, Venetian plaster, matte
     paint, textured stucco, stained wood grain), using our existing finish textures (live/public/assets/tex/plaster.bin, wall-finishes.webp, stucco_exterior
     etc.), not flat digital fills. A finish selector (Matte, Limewash, Venetian plaster, Stucco for exterior, Natural stain for wood) changes the grain and
     the sheen in the 3D result as well. The selected chip sits in the centre with its name and the colour value.
   - CURATED CHIPS. 24-30 named designer chips placed on the wheel (generic evocative names such as Bone, Oat, Travertine, Greige, Mushroom, Clay, Terracotta,
     Sage, Moss, Olive, Slate, Charcoal, Ink, Aubergine, Oxblood, Camel; NO trademarked paint-brand names), optional "snap to chips" (on by default) and
     collection tabs (Warm whites, Greiges, Earth, Deep and moody, Coastal).
   - Applies live to the 3D scene through the existing wall finish / paint pipeline (find it: engine/wallFinishes.ts, ui/ExteriorPalette.tsx, ui/SurfaceMaterials.tsx,
     editor/EditorPanel.tsx); uniform or colour updates only, no shader recompiles, no IBL recapture, 60 fps while dragging on the phone; undo/redo; saved in the
     home state, the share link and the brochure; matches what the brochure prints.
   - Phone first: wheel at least 260 px, 44 px targets, drag with one finger, keyboard arrows on desktop, aria roles, reduced-motion respected.
4. ULTRA LUXURY LOOK for the whole interface (not a new layout, a refined skin built on shared CSS tokens in one new file ui/luxury.css plus targeted edits):
   warm smoked-glass panels (not cold blue-grey), champagne/brass accent (about #cdb58a) used sparingly, ivory text (not pure white), 1 px hairline
   borders at low opacity, small-caps letter-spaced labels, an elegant serif for home names and headings (an OFL font such as Cormorant Garamond, Latin subset
   woff2, total new font payload at most 150 KB, credited in THIRD_PARTY_NOTICES.md) with a quiet sans for controls, thin 1.25 px line icons, slow soft easing
   (400-600 ms, no bounce), restrained shadows, a subtle grain only on large panels, an elegant loading screen with the wordmark. Home names and copy in a
   quiet luxury register where it does not change facts (for example "Canyon Modern" with a one-line descriptor). Keep text legible (contrast at least 4.5:1).
   The tokens must be reusable by the later design-package picker (StylePicker) without edits to its logic.

## Constraints
- Partition: you own styles.css, configurator.css, explore.css, new luxury.css, App.tsx chrome, DesignDrawer, ExteriorPalette, SurfaceMaterials, Hotspots, the new
  wheel. Do NOT change ui/StylePicker.tsx logic, furniture/*, staging or catalog (the furniture integrator owns them and will adopt your tokens).
- Do not touch groundMaterial/post/quality. Frame time and draw calls unchanged; phone first.
- Artifact only: no network at runtime, no WASM, no deploys, no pushes. LA Rebuild private data stays out of the public build.

## Acceptance
- /tmp/cuby-shots/ui-luxury-1/: before and after for every mode on phone and desktop (look at every image), the ui-footprint before/after table (after is at most
  half of before in every mode), the wheel on phone and desktop for an exterior and an interior surface with each finish, a drag capture sequence, contrast report,
  font payload size. Say plainly where it still falls short of "ultra luxury".
- tsc, vitest (colour math tests: gamut mapping, chroma curve caps, round-trips, snap), build green; tools/qa-journey.cjs and tools/qa/embed-protocol.cjs pass.
