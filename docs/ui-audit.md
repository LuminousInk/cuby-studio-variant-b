# Viewer chrome and surface colours

Canyon Modern is the reference home. The footprint tool records the union of visible panel and control bounds over the canvas in CSS pixels. It clips to the viewport, canvas, and scrolling containers, and counts overlapping controls once. Invisible controls, the canvas itself, and transparent dismiss areas contribute zero.

## Original chrome reduction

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

The rerun matched the figures in the After column for Exterior, Walk in, Plan, Tour, and Present on both viewports. The original Design measurement sampled the overview. The current Design workspace opens directly to Exterior materials. It occupies 55% of the phone viewport at half snap and 27.8% of the 1440 px desktop viewport. Viewer chrome behind it is 0% on both. The footprint report includes the workspace in its total and records the surrounding controls under `chromePercent`.

## Design workspace

Portrait phones open at half height on the first visit. Drag or flick the handle between 28%, 55%, and 90%. The handle also accepts arrow keys, Home, and End. The last height is stored for the browser session. A model tap at half drops the sheet to peek. An armed paint or eyedropper gesture takes priority. Escape or the close button dismisses the sheet. Landscape phones use a 46%-wide side panel. Desktop uses a 400 px right panel capped at one-third of the viewport.

Exterior opens to the primary finish balls. The chip rail selects the exterior area. The Colour wheel button stays at the end of the rail, and the Paint, Eyedropper, Undo, and Redo icons share the finish row with Restore original. Exterior, Packages, View, Walls, Compare, Review, Interior, and the supported Style panels use the same scrollable body. A camera offset centres the view in the exposed canvas and keeps material picking aligned. Saved camera poses and exported stills use the original framing.

Run the offline SwiftShader layout guard with a production build.

```sh
node tools/qa/sheet-layout.cjs --dist live/dist --out /tmp/cuby-shots/ui-sheet-fix-2/after
```

The report covers 360 × 640, 390 × 844, 412 × 915, 844 × 390, and 1440 × 900. It records the scrollport and visible canvas, counts complete material rows, measures the wheel, and checks for overlap and clipping outside the intended scroll regions. Before images use the previous build. Its portrait drawer had no snap positions, so the comparison captures set its height to 55% and 90% while keeping its original controls and layout. The Compare action previously opened a standalone dialog.

| Viewport | Exterior picker at half or side | Exterior picker at full | Exposed canvas at half or side |
| --- | ---: | ---: | ---: |
| 360 × 640 | 198 px | 422 px | 45% |
| 390 × 844 | 310 px | 606 px | 45% |
| 412 × 915 | 349 px | 670 px | 45% |
| 844 × 390 | 236 px | — | 54% |
| 1440 × 900 | 746 px | — | 72.2% |

At 390 × 844, half height shows three complete rows of material balls. The exterior wheel is about 250 px wide and fits above the lightness control. At 360 × 640 and in landscape, the lower edge of the exterior wheel needs a short vertical scroll. Trim / Frames and Accent need a horizontal swipe on narrow phones. Full snap leaves a 10% band of the model visible.

## Removed projection modes

Removed the Ortho, Top, Front, and Side viewer modes, the More menu switcher and its shortcuts, and the underlying camera controls, render path, picking hooks, axes metadata, and dedicated tests. The visible axes legend was already removed. New links and saved configurations omit the camera mode. Older links and saved codes ignore its value and retain their finishes, colours, and other settings.

Live Plan still has level selection and optional room labels under More. The architectural elevation exports and the brochure’s sun diagram use their own drawing calculations.

The browser check switched Aspen between Main level and Lower level and verified room labels on each. A separate run opened an old link in Orbit, restored a wall finish from a saved code with a legacy camera value, and checked the new Share link. The landscape comparison dialog fit its images, wipe control, and caption without scrolling.

## Scene overlays

| Overlay | Viewer behaviour |
| --- | --- |
| Hotspots and details | Removed the viewer markers, detail cards, and their controls. The floor-plan editor has no hotspot tool. Existing hotspot records still round-trip through imports and exports. The 360° photo tour uses one stop selector in its footer. |
| Room names | The floating room-name chip is gone. More → Views lists named exterior viewpoints and interior rooms. |
| Plan labels and room areas | Off on entry. More → Room labels shows them in Plan. Labels avoid the chrome and each other, clear on mode changes, and expire after six seconds idle. |
| Gesture hints and navigation feedback | Removed passive viewer hints. The phone joystick appears only during a navigation gesture. The tap-to-walk landing ring remains a brief response to a tap. |
| Dimensions and editor overlays | Dimensions and placement or authoring controls belong to the explicit floor-plan and furniture editing tools. The regular viewer has no dimension overlay. Pinned dimensions remain part of drawings and exports. |
| Guided tour | More → Views starts the tour. The compact tour bar shows the stop name and playback controls. |
| Status and progress | Short status messages sit by the controls. They are suppressed in Present, hide-controls mode, and while plan labels are visible. Brochure progress remains visible during the explicitly requested export. |
| Exterior paint feedback | The wall highlight belongs to the armed paint tool. The material pipeline clears it at the end of the session and before capture. |

The chrome consists of a home bar and four-button dock for Exterior, Walk in, Plan, and Design. More holds Present, Room labels in Plan, wall view, Edit interior, and a plain Views list. The list contains named views, rooms, view stepping, and guided tour playback. The main chrome dims after four seconds idle and wakes on interaction. More also offers Hide controls, with a single restore control and Escape support. Present leaves a 44 × 44 px exit control.

## Materials

The wheel uses OKLCH hue and chroma and a separate lightness range. The inner 88% stays at or below 0.045 chroma. A lightness-dependent cap limits the outer ring and gamut mapping preserves hue and lightness. There are 28 chips across five collections. Snapping begins enabled. Use the arrow keys on the wheel to browse chips or to adjust hue and chroma with snapping disabled.

The finish grain is sampled from the existing plaster, stucco and white oak texture packs and the limewash and Venetian tiles in the wall-finish atlas. The wheel and chips use neutral grain from those images. The 3D materials use their albedo and normal detail with the selected roughness. The printed schedule uses the selected sRGB hex, name when available, and finish. Lighting and tone mapping still affect the apparent colour in the 3D image.

Drag previews are coalesced to animation frames. Releasing commits one undoable change and writes the colour to the configuration. The saved state and share payload retain the exact hex and finish. Initial paint on a material without texture maps can select a new shader variant. Subsequent colour and finish changes reuse the material and shader combination. Choosing a new feature wall can add an independent material group for that wall face. The wheel does not request environment or room-probe recapture.

## Font and contrast

Cormorant Garamond is a 37,640-byte Latin variable WOFF2, bundled locally. The SIL OFL notice is included in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).

The new palette was evaluated against the lightest end of its smoked-glass gradient composited over pure white, using sRGB relative luminance. Ivory and muted text measure 10.02:1 and 6.90:1 at full opacity. Brass text over the selected-state fill measures 4.69:1. At the 86% idle opacity, ivory over the selected-state fill measures 5.36:1. Dock labels keep the ivory colour when selected. These measurements cover the new chrome tokens and wheel, with legacy editor and catalogue styles outside this palette report.

## Render check

For the sheet change, the same settled low-tier Canyon Modern view at 1440 × 900 used 184 calls and 367,657 triangles before and after. The isolated five-frame Mesa medians were 5.6 ms and 6.6 ms.

The `ui-luxury-1` comparison recorded 170 calls and 262,144 triangles per frame at the low tier. Its five-frame Mesa medians were 6.2 ms and 6.8 ms. The phone drag recorded four live previews and one committed colour. The shader program count stayed at 110 during the drag.

## Verification

The sheet layout check recorded 73 measurements across five viewports with no unexpected clipping or overlap. Touch input verified model-tap collapse, drag and flick, colour commit and undo, and snap persistence after reopening. Before and after captures, the drag sequence, the footprint report, and the layout report are in `/tmp/cuby-shots/ui-sheet-fix-2/`.

For this task, TypeScript, 369 Vitest tests, and both builds passed. The browser journey passed the Canyon Modern viewer, photo, and brochure phases. The workspace runs received SIGTERM before completion. The separate comparison and configuration checks passed, as did the embed protocol on desktop and iPhone 13 emulation.

The `ui-luxury-1` matrix covered all six modes on phone and desktop. The phone wheel was exercised with touch input, including drag, commit, undo, and redo. The brochure exported the selected Clay swatch as `#B68673` with its Matte finish. A separate browser check opened the 360° photo tour and changed panorama stops at both target viewport sizes.

In that comparison, TypeScript and the private and public builds passed. Vitest had 360 passing tests and three skips. The Canyon Modern browser journey passed in the `viewer`, `workspace`, `photo`, and `brochure` phases. The six-home switching sweep, iPhone landscape checks, and public embed protocol on desktop and iPhone 13 emulation passed. The public build asset and bundle check found no LA Rebuild layouts, style assets, or presentation catalogue entry.

The public build for this task has 446 files. This change adds no files under `live/public`.
