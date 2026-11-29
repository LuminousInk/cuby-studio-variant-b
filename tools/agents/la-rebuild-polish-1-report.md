# LA Rebuild interior polish

The five interiors have distinct floor finishes, furniture profiles, textiles, lighting, artwork, window treatments, and wall finishes. The shared work covers neutral room lighting, bathroom reflections, the fitted closet, the garage, and revised viewpoints. The Style tab and the selected-interior brochure use the same finish data.

The primary suite uses a full-size bed with two nightstands. The queen reached into the required slider approach. The closet’s open wardrobe is 1.55 m wide and 0.33 m deep, leaving the doorway and approach clear. The Bath view covers the shower and toilet, and Vanity Detail covers the basin, mirror, and sconces.

## Photos and comparison sheets

| Format | Principal rooms | Closet and garage |
|---|---|---|
| Desktop | [Before and after](/tmp/cuby-shots/la-rebuild-polish-1/desktop-before-after.jpg) | [Before and after](/tmp/cuby-shots/la-rebuild-polish-1/desktop-closet-garage.jpg) |
| Phone | [Before and after](/tmp/cuby-shots/la-rebuild-polish-1/phone-before-after.jpg) | [Before and after](/tmp/cuby-shots/la-rebuild-polish-1/phone-closet-garage.jpg) |

![Desktop principal rooms before and after](/tmp/cuby-shots/la-rebuild-polish-1/desktop-before-after.jpg)

![Phone principal rooms before and after](/tmp/cuby-shots/la-rebuild-polish-1/phone-before-after.jpg)

![Desktop closet and garage before and after](/tmp/cuby-shots/la-rebuild-polish-1/desktop-closet-garage.jpg)

![Phone closet and garage before and after](/tmp/cuby-shots/la-rebuild-polish-1/phone-closet-garage.jpg)

The comparisons use a fresh baseline build at `aca1fa6`. At task start, its app tree matched `main` at `14137a1`.

The phone capture covers every authored view in all five styles. The desktop great-room takes include a native 1600 × 1000 series. The expanded desktop sweep uses the same viewport and an 800 × 500 drawing buffer in the low tier. The phone Kitchen and Garage columns include the final camera clearance and shared garage finish pass. The desktop sweep predates those two small adjustments. [Additional desktop views](/tmp/cuby-shots/la-rebuild-polish-1/desktop-additional-views.jpg) · [Additional phone views](/tmp/cuby-shots/la-rebuild-polish-1/phone-additional-views.jpg)

The application smoke test opened the Style tab first, found five cards, switched to Japandi, undid to California Modern, and redid to Japandi. The measured drawer height was 252.3 px on a 664 px phone viewport. The test recorded zero page errors and missing requests. The phone Style tab exposes the card labels by hiding the estimate bar while the tab is open. [Browser smoke-test results](/tmp/cuby-shots/la-rebuild-polish-1/release/low-paced/ui.json) · [Style tab screenshot](/tmp/cuby-shots/la-rebuild-polish-1/release/low-paced/style-panel.png)

## Lighting and color

Measured the median RGB of a field patch on each living-room rug and converted each sample to HSV hue. California Modern’s baseline patch was 224.0°.

| Style | Authored hue | Rendered hue | Error |
|---|---:|---:|---:|
| California Modern | 40.0° | 37.5° | 2.5° |
| Japandi | 39.6° | 36.3° | 3.3° |
| Mid-Century Modern | 35.3° | 33.6° | 1.8° |
| Coastal | 41.2° | 41.5° | 0.3° |
| Warm Minimal / Organic | 33.0° | 30.0° | 3.0° |

The app uses a neutral room fallback during probe warm-up and a neutral background when capturing room reflections. The southern California sky remains the exterior environment. Captures wait for the room probe with a bounded timeout. This addresses CAM-03 as referenced in the brief and the related LA-02 and WMO-04 findings.

## Gemini critique

Gemini 3.5 Flash assessed the five unlabelled rows in the complete low-tier phone sheet. It recognized four style families. It read California Modern as Scandinavian Warm Minimalist. Its main realism criticisms were weak grounding in contact shadows, flat lighting, and low contrast. The runtime has room probes, lightmaps, PBR textures, and contact shadows. The score describes how those effects read in the rendered frames. Contact-shadow strength was increased later on the LA Rebuild raster path.

| Intended | Gemini’s identification | Photorealism |
|---|---|---:|
| California Modern | Scandinavian Warm Minimalist | 2/10 |
| Japandi | Japandi / Muted Taupe | 2/10 |
| Mid-Century Modern | Mid-Century Modern / Desert Warmth | 3/10 |
| Coastal | Coastal Modern | 2/10 |
| Warm Minimal / Organic | Warm Organic Modern / Peach Neutral | 2/10 |

[Unlabelled sheet submitted to Gemini](/tmp/cuby-shots/la-rebuild-polish-1/gemini-submitted.jpg) · [Full critique](/tmp/cuby-shots/la-rebuild-polish-1/gemini-after.txt)

Gemini 3.1 Flash-Lite also reviewed the desktop sheet. It recognized Mid-Century Modern and Coastal, and described the other rows as neutral minimalist, cold modern, and warm transitional. Individual scores remained 2–3/10, with an overall score of 2.2/10. The style-identification target remains open, particularly for California Modern. Both reviews cited weak grounding and low lighting contrast. [Desktop sheet submitted to Gemini](/tmp/cuby-shots/la-rebuild-polish-1/gemini-desktop-reviewed.jpg) · [Desktop critique](/tmp/cuby-shots/la-rebuild-polish-1/gemini-desktop.txt)

## Phone performance

Compared the Living, Kitchen, Primary Closet, and Garage for each of the five styles on each phone quality tier. The raw comparison includes per-view triangle counts and identifies the build for each sample. Software rendering was used to count draw calls. Device frame rate was unmeasured. [All 40 matched comparisons](/tmp/cuby-shots/la-rebuild-polish-1/phone-draw-calls.csv)

| Tier | Matched views | Draw calls versus baseline | Largest increase |
|---|---:|---:|---|
| Low | 20 | 1,276 → 1,305 (+2.3%) | Japandi Living, 71 → 78 (+9.9%) |
| Medium | 20 | 2,092 → 2,044 (−2.3%) | California Modern Primary Closet, 107 → 112 (+4.7%) |

Each sampled view stayed within the +10% cap. Low-tier triangles totaled 1,721,869 before and 1,885,779 after across the 20 sampled frames. Medium-tier triangles totaled about 4.21 million before and 2.90 million after. The final build was used for every low-tier sample and for retesting the last garage-only change at medium.

## Tests and assets

- TypeScript and Vite production builds completed. Across 13 Vitest suites, 101 tests passed and the optional layout-solver regeneration case was skipped. The suites cover style layout lint, viewpoint composition, staging, material and furniture goldens, lightmaps, Build/Buy, Save as new, the guided tour, and furniture batching.
- Only the LA Rebuild materials golden was regenerated. The floor shader, changed finishes, and added fixture materials have targeted diffs. The baked shell key and existing lightmaps remain valid.
- A production-browser brochure check supplied captured stills to the export layout. The resulting five-page PDF put Japandi on the selected page, carried through the Honey oak and dark kitchen upgrades, and used separate Primary cladding and Secondary cladding labels. A separate full live-export attempt stalled during cover capture under software rendering. [Brochure layout proof](/tmp/cuby-shots/la-rebuild-polish-1/pdf-check/desktop-paced/la-rebuild-brochure.pdf)
- The app adds four artifact asset files, moving the asset count from 253 to 257. This includes one bundled CC0 armchair model, two CC0 artwork files, and one 34 KB style preview atlas. The existing CC BY 4.0 catalog credits remain in the credits panel. [Poly Haven armchair](https://polyhaven.com/a/modern_arm_chair_01) · [AIC Maisaka](https://www.artic.edu/artworks/4374) · [AIC Mishima](https://www.artic.edu/artworks/10926)
- Variant A’s open closet design was adapted to the measured reach-in opening. The Mid-Century style uses the repository’s existing licensed lounge chair. [Poly Haven Mid Century Lounge Chair](https://polyhaven.com/a/mid_century_lounge_chair)

## Findings

The table covers all 10 P0 and 52 P1 findings. I checked the review's unverified observations against the current app code and available baseline views. The proposed queen fit was refuted by the slider approach check. The lighting and bare-mirror issues reproduced after the upstream merges, while the home geometry and baked shell inherited those improvements.

| ID | Severity | Status | Change |
|---|---|---|---|
| CAM-01 | P0 | Fixed | Built a two-bay open wardrobe with hanging and folded clothes. The unit is 1.55 m wide and 0.33 m deep to preserve the opening clearance. |
| CAM-02 | P1 | Fixed | Pinned the Variant A Modern Arm Chair 01 in olive upholstery. |
| CAM-04 | P1 | Fixed | Preserved oak scan textures, including when a wood finish is picked in the editor. |
| CAM-05 | P1 | Fixed | Added a second nightstand and lamp, aligned the bed to the window bay, and deepened the duvet drape. The full-size bed preserves the slider lane. |
| CAM-07 | P1 | Fixed | Added a third peninsula pendant and replaced the dark cone shades with matte ceramic. |
| CAM-09 | P1 | Fixed | Enlarged the rug, placed the plant behind the sofa, added a side table and staged a taller mantel with artwork. |
| CAM-10 | P1 | Fixed | Pinned the California Modern and Coastal sofa scans, with a test of the selected model keys. |
| CAM-14 | P1 | Fixed | Pulled back the bedroom camera and reduced the scale of the twin sham, pillow, and throw. |
| JAP-01 | P1 | Fixed | Used a honed concrete worktop with material-specific roughness. |
| JAP-02 | P1 | Fixed | Shared the open wardrobe and centered the view through the closet opening. |
| JAP-05 | P1 | Fixed | Cooled the smoked-ash cabinet tint and used a plaster hood. |
| JAP-06 | P1 | Fixed | Added ridged paper shades with a fiber pattern and a soft glow for pendants and table lamps. |
| JAP-08 | P1 | Fixed | Used the Variant A armchair and oak nightstand scans with low platform seating, smoked-ash frames, cord seats and timber stools. |
| JAP-10 | P1 | Fixed | Added two CC0 Hiroshige prints and hung primary art on the east wall. |
| MCM-01 | P0 | Fixed | Color-calibrated walnut cabinets and the timber used by case goods, bed frames and seating. |
| MCM-02 | P0 | Fixed | Set a saddle-leather albedo target against the measured texture and kept its normal and roughness maps. |
| MCM-03 | P1 | Fixed | Reused the existing Poly Haven Mid Century Lounge Chair asset with its credited timber shell. |
| MCM-05 | P1 | Fixed | Used a deeper smoked-oak floor with a distinct plank repeat, grain and roughness. |
| MCM-07 | P1 | Fixed | Added a molded shell chair with tapered legs and struts, and a round pedestal dining table. |
| MCM-09 | P1 | Fixed | Replaced the grid hairlines with a woven diamond motif using one material. |
| MCM-10 | P1 | Fixed | Authored geometric prints and moved the portrait Hartley into the hall. |
| MCM-11 | P1 | Fixed | Lowered and narrowed the guest twin sham to sit within the headboard silhouette. |
| MCM-12 | P1 | Fixed | Aligned the bed to the back window bay with room for the slider approach and added two nightstands. |
| MCM-13 | P1 | Fixed | Shared the open wardrobe and corrected the doorway camera. |
| COA-02 | P1 | Fixed | Used a pale oak color target with muted grain and a distinct plank repeat. |
| COA-04 | P1 | Fixed | Calibrated the procedural timber to a bleached oak albedo and used it for the case goods. |
| COA-06 | P1 | Fixed | Added a woven lounge, rush dining seats, backed stools and woven shades. |
| COA-12 | P0 | Fixed | Shared the open wardrobe, door framing and two-bay interior. |
| COA-13 | P1 | Fixed | Assigned the room capture to the mirror and projected its reflection within the room box. |
| WMO-01 | P0 | Fixed | Shifted the painted cabinet recipe to greige putty, retained subtle grain and added timber on the peninsula. |
| WMO-02 | P0 | Fixed | Replaced the cabinet slab with an open fitted wardrobe and framed it through the opening. |
| WMO-03 | P0 | Fixed | Used light warm oak with a lower grain contrast and a matte surface. |
| WMO-04 | P1 | Fixed | Neutralized the shared interior daylight capture and fallback to remove outdoor blue spill across soft goods and tops. |
| WMO-05 | P1 | Fixed | Expanded the lounge seat, narrowed and rounded the arms, and resized its throw pillow. |
| WMO-06 | P1 | Fixed | Built an oval dining table on a broad stone drum pedestal and paired it with barrel chairs. |
| WMO-07 | P1 | Fixed | Added oat drapery, a kitchen Roman shade and primary suite window treatments. |
| WMO-08 | P1 | Fixed | Added gallery-wrapped clay-tone abstract art. |
| WMO-09 | P1 | Fixed | Used unmodified oak scan albedos for the nightstands. |
| WMO-10 | P1 | Fixed | Added linen, ceramic, shade, duvet and throw colors with a rounded upholstered headboard. |
| WMO-11 | P1 | Fixed | Added matte plaster pendants, a stone-base brass floor lamp, ceramic table lamps and timber stools. |
| WMO-12 | P1 | Fixed | Reduced the twin bedding profile and changed the camera and throw. |
| WMO-13 | P1 | Fixed | Replaced the away-facing arc with a brass-stem lamp placed beside the seating. |
| WMO-14 | P1 | Fixed | Used the bathroom reflection probe for the round mirror. |
| LA-01 | P0 | Fixed | Replaced the edge-on wardrobe slab with fitted open storage and composed a view down the doorway axis. |
| LA-02 | P0 | Fixed | Kept sky IBL outdoors and used a neutral fallback and neutral-background room captures while walking indoors. Still capture now waits for the active room probe with a bounded timeout. |
| LA-03 | P0 | Fixed | Gave the five floors separate albedo, plank repeat, grain and roughness settings. The UI and brochure use the authored floor colors. |
| LA-04 | P1 | Fixed | Enabled explicit model choices from the credited catalog. Kept procedural pieces where their shape, scale or placement is specific to a style. |
| LA-05 | P1 | Fixed | Put a print above the hearth and a separate print left of the dining shade. |
| LA-06 | P1 | Fixed | Moved the Japandi primary print to the east wall and added two nightstands. Layout lint requires a full bed to keep the slider lane. |
| LA-07 | P1 | Fixed | Composed the Bath view around the toilet and shower and added Vanity Detail. |
| LA-08 | P1 | Fixed | Reversed the garage view toward lidded storage bins and a steel-frame workbench. |
| LA-09 | P1 | Fixed | Made the peninsula overview the Kitchen view and kept the separate Galley view. |
| LA-10 | P1 | Fixed | Changed the dining shot to an oblique angle and reversed the hall shot to look through the passage. |
| LA-12 | P1 | Fixed | Calibrated the saddle-leather target without losing the map detail. |
| LA-13 | P1 | Fixed | Used soft sage and greige paint colors with a subtle grain normal and roughness map. |
| LA-14 | P1 | Fixed | Assigned five different rug treatments, separate bath-mat material and style-specific bedding colors. |
| LA-15 | P1 | Fixed | Added window treatments to the living room, kitchen and bedrooms, with Roman shades throughout Japandi. |
| LA-16 | P1 | Fixed | Added style-specific bedroom fixtures and vanity sconces within the existing practical light pool. |
| LA-17 | P1 | Fixed | Layered bath and accent wall finishes under the client’s paint. Low quality uses the finish colors without loading the texture atlas for untouched defaults. |
| LA-18 | P1 | Fixed | Added the first-tab Style picker, swatches, loading state, indoor fly-in, tour and named comparison. The style controls reuse the existing edit history. |
| LA-19 | P1 | Fixed | Preserved the interior style family on Save as new, including from older built-in LA overrides. Added a regression test. |
| LA-21 | P1 | Fixed | Made the selected style a five-view page using the active upgrades. The other looks use the same preview atlas as the Style tab. |
