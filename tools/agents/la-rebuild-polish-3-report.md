# LA Rebuild production lighting and interiors

All five styles use separate day and golden-hour Cycles illumination. The final atlas sets range from 1,075 × 1,074 to 1,120 × 1,118. Wall UVs average 22.2 texels per metre. The bake uses a 512-sample cap, a 0.009 adaptive noise threshold, six diffuse bounces, and Open Image Denoise with albedo and object-space normal guides. Four texels of chart dilation protect linear filtering. The bake pipeline reuses the original ten WebPs, shared UV file, and manifest, totaling 5,911,523 bytes. It can resume from completed passes in the same cache.

The first matched render exposed a broad luminance pattern in the existing limewash albedo. The regenerated wall atlas reduces that pattern in limewash, Venetian plaster, and tadelakt while keeping fine surface detail. A chart-local pass also reduces residual baked noise on large plaster planes while preserving floor contacts. The nine other wall finish cells match the prior atlas pixel for pixel. The native-size California Modern dining crop has a smooth wall gradient with fine plaster texture. The residual in its blurred 8-bit luma, after removing the broad gradient, fell from 8.49 to 2.90.

Lightmapped receivers write their bake weight into the HDR scene buffer for N8AO. Its composite uses that weight to fade the secondary occlusion while retaining contact around movable pieces. The amount tracks the bake through time-of-day changes and Build/Buy edits. The phone retains the full atlas via linearly filtered RGB9_E5, renders the existing wall finishes at 256 pixels per cell, and shades movable furniture with a window area light and the existing 32-pixel room probe. All tiers use the same AgX tone mapper.

Honed and polished stone use new normal and roughness maps independently of the existing stone color. The oak grain details follow the bundled floor scan. The bouclé pack is a repeating loop weave. Existing plaster, veneer, linen and leather maps retain metre-based UVs. Broad wraps appear at 0.54 m for honed stone, 0.78 m for polished stone and 0.15 m for bouclé. California Modern has olive seats and a cane weave, a terracotta still life, California fan palm prints, and textured plaster lighting. Warm Minimal uses tonal art and oat textiles. Japandi pairs darker smoked ash and charcoal concrete with paper lanterns. Coastal uses a more distinct sea-glass paint and keeps visible wainscot on phone.

LA kitchen slabs use a 4.5 mm edge easing, shaker panels use 2.5 mm eased edges, and the square dining-chair legs have 2 mm chamfers. The shared builders preserve the prior defaults for other homes. Only the LA materials golden was regenerated. Cycles, Open Image Denoise, xatlas, and N8AO were already integrated in the project. The four new surface packs are CC0 1.0.

## Verification

TypeScript and the Vite production build passed. The 15 relevant Vitest suites passed 98 tests, with the optional layout regeneration skipped. After the final palette changes, the lightmap, materials golden, and LA style suites passed another 56 tests, with the same optional case skipped. The other homes' geometry and materials goldens passed. A matched Woodland Modern high-tier image changed by an average of 0.00078 per 8-bit RGB channel. [Suite output](/tmp/cuby-shots/la-rebuild-polish-3/tests-final.log)

The browser loaded named day and golden atlases for all five styles. Moving the sofa faded the authored lightmap to zero, undo restored a weight above 0.99, golden hour selected the golden atlas at weight 1, and night faded the daylight bake out. [Runtime verification](/tmp/cuby-shots/la-rebuild-polish-3/runtime-lightmaps.log)

The Vite output contains 292 files. The artifact packager emits a page with 290 assets, for 291 published files. There are four new texture packs and zero new lightmap files.

| Phone tier | Matched views | Draw calls, before → after | Largest increase | Triangles, before → after | Software FPS equivalent, before → after |
|---|---:|---:|---:|---:|---:|
| Low | 45 | 2,806 → 2,805 | 0.0% | 4,008,221 → 4,006,685 | 77.5 → 68.0 |
| Medium | 45 | 4,368 → 4,367 | 0.0% | 5,854,204 → 5,853,180 | 57.5 → 69.9 |

The timings are median synchronized render measurements in software GL at 195 × 332. Capture and shader warm-up compete for CPU time, so these figures describe this harness. The draw comparison covers nine authored views per style. [Per-view measurements](/tmp/cuby-shots/la-rebuild-polish-3/phone-draw-calls.csv)

## Contact sheets

- [Desktop high, before and after](/tmp/cuby-shots/la-rebuild-polish-3/desktop-before-after.jpg)
- [Phone low, before and after](/tmp/cuby-shots/la-rebuild-polish-3/phone-before-after.jpg)
- [California Modern dining wall at 100%](/tmp/cuby-shots/la-rebuild-polish-3/california-modern-dining-100-percent.png)
- [Warm Minimal/Organic kitchen wall at 100%](/tmp/cuby-shots/la-rebuild-polish-3/warm-minimal-organic-kitchen-100-percent.png)

## Gemini blind review

Gemini 3.1 Flash-Lite reviewed the two unlabelled six-view sheets using the same prompt as polish-2. The first full review scored 4.2 on desktop and 4.9 on phone and swapped California Modern with Warm Minimal/Organic in both tiers. The final sheets include the brighter California finish and original fan palm prints, plus quieter textiles and art for Warm Minimal/Organic. Gemini still swapped those two rows. The style and realism acceptance gates remain open.

| Intended style | Desktop match | Desktop realism | Phone match | Phone realism |
|---|---|---:|---|---:|
| California Modern | Warm Minimal/Organic | 4/10 | Warm Minimal/Organic | 4.5/10 |
| Japandi | Japandi | 5/10 | Japandi | 5/10 |
| Mid-Century Modern | Mid-Century Modern | 5/10 | Mid-Century Modern | 4/10 |
| Coastal | Coastal | 5/10 | Coastal | 4/10 |
| Warm Minimal/Organic | California Modern | 5/10 | California Modern | 4.5/10 |
| Overall | 3/5 correct | 4.8/10 | 3/5 correct | 4.4/10 |

The final model feedback focused on weak perceived lighting depth, wide-angle stretching, and simplified furniture silhouettes. The screenshots and draw counts came from headed Chromium with software GL in the artifact CSP harness. [Desktop review](/tmp/cuby-shots/la-rebuild-polish-3/gemini-desktop-blind.txt) · [Phone review](/tmp/cuby-shots/la-rebuild-polish-3/gemini-phone-blind.txt)
