# Aspen surface ID masks

Four 2048 x 1152 masks cover clay shots 07-10. [masks.json](masks/masks.json) maps each RGB color to a group and records per-shot pixel counts. The [contact sheet](masks/masks-contact.png) shows the archived clay, the flat IDs, and the IDs over the clay at 45% opacity. The overlay leaves `other` clear.

| Shot | Distinct RGB colors | Visual registration checked |
| --- | ---: | --- |
| 07 Entry foyer | 12 | Doorway, pendant, glazing and rugs |
| 08 Great room and kitchen | 12 | Slider and window outlines, sofa, seating and kitchen |
| 09 Kitchen island | 8 | Counter and waterfall edge, cabinetry, stools and pendant edges |
| 10 Lower suite bedroom | 9 | Ceiling, wardrobe, nightstands, rug and stair boundary |

The [capture script](../../../tools/model-home/capture-masks.mjs) reuses the public bundle, loopback server, browser launcher and shot setup from `capture-aspen.mjs`. The scene was available through `window.engine`. A Vite transform adds metadata in memory before furniture batching and records index ranges for opening trim and sconce bodies. The first review exposed a packed dining model whose hierarchy differed from an assembled set. The final hook handles both and checks that the furnishings loaded.

Shot 08's walk preset landed at X=5.35 m during replay. Its archived clay camera was at X=5.45 m. The script applies the recorded position, aim and FOV to all four shots after normal walk setup. It then draws the scene with temporary unlit materials into a single-sample target, bypassing post effects, fog and shadows and retaining alpha-tested cutouts. It restores materials and renderer state after each pass.

## Verification

- `node --check tools/model-home/capture-masks.mjs` passed. `node tools/model-home/capture-masks.mjs` completed in headless Chromium via Puppeteer Core.
- The script checked position, aim and FOV against the clay manifest to within 0.000001. The replay matched the archived decoded RGB exactly for shots 09 and 10. The mean error per 8-bit channel was below 0.0001 for shots 07 and 08.
- The script decoded every mask pixel. A separate Python standard-library PNG decode of the saved files confirmed the dimensions against clay, full opacity, and the exact palette counts recorded in `masks.json`. All 12 declared groups occur across the set.
- I inspected the four overlays in the contact sheet. The ID edges followed the visible features listed above. Clay edges can contain blended pixels from antialiasing. Each mask pixel has one ID.
- `git diff --quiet` and `git diff --cached --quiet` both exited 0.

## Group limits

`windows` covers visible glazing and tagged window and slider trim. Furniture behind a pane has no separate ID at the same pixel. Unnamed parts of packed dining sets fall into `other` when their mesh hierarchy does not identify the table or chairs. The bed, stairs, artwork, and separately modeled cabinet hardware and appliances also fall into `other`. Finish group IDs are shared across objects, including the island and wall cabinetry. Alignment to generated images or video is UNVERIFIED.
