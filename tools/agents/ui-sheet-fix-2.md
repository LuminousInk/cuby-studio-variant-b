TASK=ui-sheet-fix-2. Read tools/agents/COMMON.md first. Runs AFTER ui-luxury-1 has merged: build on its tokens (live/src/ui/luxury.css), chrome, colour wheel and docs/ui-audit.md.

## Owner's words (screenshot: /tmp/cuby-shots/ui-sheet-fix-2/input/design-sheet-phone-3px-picker.jpg, phone, Canyon Modern, Design sheet open)
"I get like 3 pixels of material picker. Remove ortho button and feature." The Design your home sheet fills the lower half of the phone but its header, six tabs, five
sub-tabs, Paint/Eyedropper/undo/redo row, finish title and swatch row use all of it: the actual material picker (finish balls / the colour wheel) shows about 3 px at the bottom.

## Do
1. DESIGN SHEET LAYOUT. Rebuild the sheet so the picker is the main thing:
   - A real bottom sheet with three snap heights (peek about 28 percent, half about 55 percent, full about 90 percent of the viewport), drag handle, flick to snap, opens at half,
     remembers the last height per session, Escape or the close button dismisses it, and tapping the model area while it is at half collapses it to peek.
   - The header collapses to ONE 44 px row (small-caps home name left, close right). The top-level tabs (Exterior, Packages, View, Walls, Compare, Review) become one horizontally
     scrollable 40 px row of text tabs with a champagne underline. The sub-tabs (Primary cladding, Secondary cladding, Roof, Trim/Frames, Accent) become a single scrollable chip row
     of 32 px. The tool row (Paint, Eyedropper, undo, redo) becomes icon-only 36 px buttons on one line together with the finish name and "Restore original".
   - The picker area is `flex: 1 1 0; min-height: 0; overflow-y: auto` and gets AT LEAST 55 percent of the sheet height at half snap and AT LEAST 180 px on a 390x844 phone at any snap
     except peek. On a 360x640 phone it still gets at least 140 px. The finish ball grid shows at least two full rows, the colour wheel at least 240 px wide.
   - The 3D view stays visible: at half snap at least 40 percent of the viewport height is canvas; the model is re-framed (camera offset) so the selected surface is not hidden by the sheet.
   - Landscape phone (844x390): a side panel (about 46 percent width) instead of a bottom sheet. Desktop: a right-hand panel 380-420 px wide, full height, never covering more than a third of the canvas.
   - Do this for EVERY Design tab (Exterior, Packages, View, Walls, Compare, Review) and for the Walls/Interior editor panels that use the same sheet component.
2. MEASURE AND GUARD. Write tools/qa/sheet-layout.cjs (headless, SwiftShader, no GPU needed) that opens each Design tab at 360x640, 390x844, 412x915 and 844x390 and 1440x900 and reports
   the picker area height, canvas visible fraction, and any clipped or overlapping controls; it must fail if the picker area is below the minimums above. Add it to tools/qa-journey.cjs or document it in docs/ui-audit.md.
3. REMOVE ORTHO COMPLETELY. Delete the Ortho button and the whole orthographic/projection feature added by shapespark-parity-1: the Ortho/Top/Front/Side projection modes and their
   switcher, keyboard shortcuts, the axes legend, the `projection` state, URL/share-link parameters and `ui/state.ts` fields, engine/camera code that exists only for them, copy in the More menu,
   the brochure or docs, and their tests (keep any test that also covers surviving behaviour). The 2D Plan view stays (it is a different feature); verify Plan still works, including levels
   and room labels. Make sure old saved states and old share links that contain the removed parameters still load (ignore them silently). List what you removed in docs/ui-audit.md.
4. Re-run tools/qa/ui-footprint.cjs and keep the chrome footprint under the numbers achieved by ui-luxury-1; check every mode on phone and desktop for overlaps or clipped controls.

## Constraints
- Artifact only: no network at runtime, no WASM, no deploys, no pushes. Public build must not contain LA Rebuild data. Frame time and draw calls unchanged.
- Hotspots and the Views box are already gone (owner request); do not bring them back. Do not touch furniture/staging/catalog, groundMaterial/post/quality, or the site folder.

## Acceptance
- /tmp/cuby-shots/ui-sheet-fix-2/: before/after of every Design tab on a 390x844 phone at half snap and full snap (look at every image), landscape and desktop, the sheet-layout report, a drag sequence.
  The material picker (finish balls and the wheel) must be comfortably usable with one thumb. Say plainly what is still cramped.
- tsc, vitest, build green; tools/qa-journey.cjs and tools/qa/embed-protocol.cjs pass; docs/ui-audit.md updated.
