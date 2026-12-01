# Viewer chrome and surface colours

Canyon Modern is the reference home. The footprint tool records the union of visible panel and control bounds over the canvas in CSS pixels. It clips to the viewport, canvas, and scrolling containers, and counts overlapping controls once. Invisible controls, the canvas itself, and transparent dismiss areas contribute zero. The reports sample active chrome. Design open means first opening the Design drawer. A colour-editing or material-painting session opens the larger workspace on request.

## Footprint

| Viewport | Mode | Before | After | Remaining |
| --- | --- | ---: | ---: | ---: |
| Phone | Exterior | 27.829% | 6.946% | 25.0% |
| Phone | Walk in | 22.683% | 6.946% | 30.6% |
| Phone | Plan | 28.689% | 6.946% | 24.2% |
| Phone | Design open | 40.280% | 18.797% | 46.7% |
| Phone | Tour | 15.325% | 3.646% | 23.8% |
| Phone | Present | 1.617% | 0.588% | 36.4% |
| Desktop | Exterior | 13.332% | 1.823% | 13.7% |
| Desktop | Walk in | 9.121% | 1.823% | 20.0% |
| Desktop | Plan | 8.361% | 1.823% | 21.8% |
| Desktop | Design open | 32.977% | 4.774% | 14.5% |
| Desktop | Tour | 6.340% | 0.926% | 14.6% |
| Desktop | Present | 0.411% | 0.149% | 36.3% |

The viewports were 390 × 844 CSS pixels on phone and 1440 × 900 on desktop. The desktop baseline exterior capture includes the original software-graphics toast. An earlier desktop exterior capture without the toast measured 9.698%, and the result also clears that stricter baseline.

## Scene overlays

| Overlay | Viewer behaviour |
| --- | --- |
| Hotspots and details | Removed the viewer markers, detail cards, and their controls. The floor-plan editor has no hotspot tool. Existing hotspot records still round-trip through imports and exports. The 360° photo tour uses one stop selector in its footer. |
| Room names | The floating room-name chip is gone. More → Views lists named exterior viewpoints and interior rooms. |
| Plan labels and room areas | Off on entry. More → Room labels shows them in Plan or the orthographic top view. Labels avoid the chrome and each other, clear on mode changes, and expire after six seconds idle. |
| Gesture hints and navigation feedback | Removed passive viewer hints. The phone joystick appears only during a navigation gesture. The tap-to-walk landing ring remains a brief response to a tap. |
| Dimensions and editor overlays | Dimensions and placement or authoring controls belong to the explicit floor-plan and furniture editing tools. The regular viewer has no dimension overlay. Pinned dimensions remain part of drawings and exports. |
| Projection axes | Removed the floating axes legend. The current projection is named in More. |
| Guided tour | More → Views starts the tour. The compact tour bar shows the stop name and playback controls. |
| Status and progress | Short status messages sit by the controls. They are suppressed in Present, hide-controls mode, and while plan labels are visible. Brochure progress remains visible during the explicitly requested export. |
| Exterior paint feedback | The wall highlight belongs to the armed paint tool. The material pipeline clears it at the end of the session and before capture. |

The chrome consists of a home bar and four-button dock for Exterior, Walk in, Plan, and Design. More holds Present, Room labels where applicable, wall view, Edit interior, projections, and a plain Views list. The list contains named views, rooms, view stepping, and guided tour playback. The main chrome dims after four seconds idle and wakes on interaction. More also offers Hide controls, with a single restore control and Escape support. Present leaves a 44 × 44 px exit control.

## Materials

The wheel uses OKLCH hue and chroma and a separate lightness range. The inner 88% stays at or below 0.045 chroma. A lightness-dependent cap limits the outer ring and gamut mapping preserves hue and lightness. There are 28 chips across five collections. Snapping begins enabled. Use the arrow keys on the wheel to browse chips or to adjust hue and chroma with snapping disabled.

The finish grain is sampled from the existing plaster, stucco and white oak texture packs and the limewash and Venetian tiles in the wall-finish atlas. The wheel and chips use neutral grain from those images. The 3D materials use their albedo and normal detail with the selected roughness. The printed schedule uses the selected sRGB hex, name when available, and finish. Lighting and tone mapping still affect the apparent colour in the 3D image.

Drag previews are coalesced to animation frames. Releasing commits one undoable change and writes the colour to the configuration. The saved state and share payload retain the exact hex and finish. Initial paint on a material without texture maps can select a new shader variant. Subsequent colour and finish changes reuse the material and shader combination. Choosing a new feature wall can add an independent material group for that wall face. The wheel does not request environment or room-probe recapture.

## Font and contrast

Cormorant Garamond is a 37,640-byte Latin variable WOFF2, bundled locally. The SIL OFL notice is included in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).

The new palette was evaluated against the lightest end of its smoked-glass gradient composited over pure white, using sRGB relative luminance. Ivory and muted text measure 10.02:1 and 6.90:1 at full opacity. Brass text over the selected-state fill measures 4.69:1. At the 86% idle opacity, ivory over the selected-state fill measures 5.36:1. Dock labels keep the ivory colour when selected. These measurements cover the new chrome tokens and wheel, with legacy editor and catalogue styles outside this palette report.

## Render check

A settled Canyon Modern exterior at the low tier on Mesa reported 170 calls and 262,144 triangles in every measured frame before and after. The median of five synchronized frame samples was 6.2 ms before and 6.8 ms after. These are software-renderer samples. The phone drag recorded four live previews and one committed colour. The shader program count stayed at 110 during the drag. Frame cadence on a physical phone remains unmeasured.

## Verification

The screenshot matrix covers all six modes on phone and desktop. The phone wheel was exercised with touch input, including drag, commit, undo, and redo. The swatch list still requires a short scroll on a 390 px phone. The brochure exported the selected Clay swatch as `#B68673` with its Matte finish. A separate browser check opened the 360° photo tour and changed panorama stops at both target viewport sizes.

TypeScript and the private and public builds passed. Vitest had 360 passing tests and three skips after an isolated retry of one timed-out test. The Canyon Modern browser journey passed in the `viewer`, `workspace`, `photo`, and `brochure` phases. All 21 workspace steps passed on the rerun with the new 360° selector. The six-home switching sweep and the iPhone landscape checks passed. The public embed protocol passed on desktop and iPhone 13 emulation. The public build asset and bundle check found no LA Rebuild layouts, style assets, or presentation catalogue entry.

The merged public Vite output has 704 files, above the repository’s 512-file publishing limit. This change adds no files under `live/public`. The new font is inlined in the stylesheet.
