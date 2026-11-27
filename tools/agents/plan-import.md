TASK=plan-import. Read tools/agents/COMMON.md first and follow it.
Goal: let a user upload their own drawings and turn them into a home. In the 2D plan editor (src/editor, konva): "Import drawing"
accepts PNG/JPG and PDF (render PDF pages client-side with pdfjs-dist if installed, otherwise images only - say which in your
report; no WASM, workers via blob only), shows it as a semi-transparent underlay; scale calibration (click two points, enter the
real distance in ft/in), rotate/offset; then trace walls, doors, windows and rooms over it with the existing tools, with
snapping to underlay lines where cheap. Also a "Site" mode: trace the lot boundary from a site plan and set slope direction,
so terrain, lawn and planting follow the lot. Save as a new home in the collection (local storage/share code like edits).
Verify by importing a rendered page of /root/.claude/uploads/a9a3d4d9-85a0-5dc5-b3f7-014c619c6af5/94672f22-08_Cuby_-_Aspen_Renderings_Custom.pdf
page 1 (pdftoppm), calibrating, tracing a few walls; screenshots phone + desktop, no console errors.
