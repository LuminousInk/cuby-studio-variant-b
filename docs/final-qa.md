# Final studio QA

Tested the merged studio at `111fed7` plus the small fixes in this worktree. Production builds and browser evidence are local under `/tmp/cuby-dist/final-qa-1/` and `/tmp/cuby-shots/final-qa-1/`. Client imagery stays in the local private check folders. The before/after images in the repo show Canyon Modern. The build, component checks, and sampled browser paths are verified. The complete journey and desktop performance gates are still open.

## Changes

| Finding | Fix |
| --- | --- |
| A copied artifact link could open a default design on another device when the sender changed the cladding, wall finish, package or time without using the custom colour editor. The singular artifact URL also escaped recognition. | Both share entry points now encode the configuration and recognize both artifact path forms. View-only links carry the same choices with the view-only prefix. View-only links keep their full hash across reloads. Short home routes still restore saved local choices. |
| The Canyon Modern terrace opening cropped the house on a narrow phone. | Use the existing portrait framing rule on this view, as on Aspen and Modern Farmhouse. Back up only when the widest lens still clips the house bounds. The wider phone view shows more of the home, lawn and foreground planting. |
| The horizontally scrolling Design tabs had 40 px targets. | Give the tabs 44 px of height, keep horizontal scrolling and raise the half snap from 55% to 56% so the picker keeps its measured share on a 640 px screen. |
| The Tab loop in modal panels skipped controls such as the share fallback field, native selects and disclosure summaries when finding the first and last tab stops. | Include those controls and filter disabled, hidden and inert elements from the tab loop. |
| The journey script ignored the requested portrait dimensions after its landscape round trip. | Apply the requested viewport before landing and restore it after landscape. |

[Before portrait framing](qa-images/canyon-portrait-before.jpg) · [After portrait framing](qa-images/canyon-portrait-after.jpg)

## Geometry, visual review and remaining work

The interior validator audited 20 low-detail packages. It found zero errors and zero floating flags. It flagged 55 close-clearance and orientation warnings across three homes. The full report, with the room and item behind each flag, is in `interior-private/`. The results are geometric hints and some are expected from authored seating arrangements.

I reviewed screenshots locally against the rubric. The public phone frame uses a compact home pill and four-control dock with the architecture as the focal point. Seven default controls are available when the chrome is awake, with three in the home pill and four in the dock. Present has one exit. The normal text token over the light end of the glazed panel on a white background gives an estimated 6.93:1 contrast. That estimate covers the panel at full opacity. Accent use is visually restrained. The code sets 500 ms for chrome fades, 700 ms for panel motion and 800 ms for each half of a scene transition. Reduced motion uses opacity for scene transitions. I used touch on the phone, keyboard on the desktop landing, and reduced motion in the diagnostic capture sessions. The sheet drag strip is captured. Full scene transition timing remains unmeasured.

The strongest remaining visual issues were the thin inactive dock icons, smaller secondary controls in the material toolbar, and foreground lawn or foliage taking up much of some portrait exteriors. The Canyon Modern framing fix trades a tight crop for more exterior context. The left foreground tree still overlaps the patio. Some tighter room stations show little more than a window or door. The 360 × 640 baseline pantry frame was caught under the transition veil and could not serve as a room-quality reference.

The panorama batch failed before this snapshot. Each shipped 360° tour uses its existing two stations. The new panoramic assets, stills, Studio site work and optional walkthrough were not present at this commit. The threejsresources.com research report was also absent. The site and still assets were kept out of this change.

The no-upload rule applies to screenshot review. I used the UI rubric and local image review. The Gemini script sends images to an external API, so this pass did not run it on captures.

## Browser coverage

The complete home × device × feature matrix remains open. The six exteriors were captured at all three requested sizes. The visual runs under `sweep/` exercised the normal engine camera and Design UI. The journey runs used browser pointer or keyboard actions. I inspected the captures and contact sheets locally.

| Home | 360 × 640 and 390 × 844 | 1440 × 900 |
| --- | --- | --- |
| Canyon Modern | Exterior, Plan and all Design tabs at both sizes. All five authored main room views at 390. Ten baseline room-menu stations at 360, with one captured under the veil. | Exterior, great room, Plan and Design Exterior. |
| Aspen | Exterior, great room, Plan and Design Exterior. | Exterior. Other live views pending. |
| Modern Farmhouse | Exterior, porch entry, Plan and Design Exterior at both sizes. The great room was also captured at 390. | Exterior at the low render tier. |
| Palisades 694 | Exterior, living room, Plan and Design Exterior. | Exterior at the low render tier. |
| Palisades 1118 | Exterior, great room, Plan and Design Exterior. | Exterior at the low render tier. |
| LA Rebuild, private | Exterior and great room at both sizes. Plan and Design Exterior at 390. | Exterior at the low render tier. |

A separate Canyon Modern check at 390 × 844 opened Time of day and Sun study, paused the guided tour, selected both 360° rooms, surfaced a copyable link and validated the PDF, DXF, SVG ZIP and IFC file headers through a local download stub. A follow-up confirmed the Midday setting at 12:30 and a completed sun analysis in 6.1 seconds. See `lighting/woodland-modern/checks.json`. The second 360° capture showed a close wall, so its starting direction needs a clean retest. See `features/woodland-modern/checks.json`.

The verified wheel interaction, blank floor-plan creation and sampled browse checks cover shared Studio controls. Full tour playback, every room, saved-configuration reload and the entire export and editing sequence still need a successful per-home replay at every viewport. The software browser was interrupted on several long runs. One action run stalled under the Walk in transition veil. The complete `qa-journey` acceptance gate remains open. Its public landing, home-switch and history phases passed. `ui-footprint` captured Exterior, Walk in, Plan, Design and Present before its run was interrupted. The earlier wake and transition timing invalidated some footprint samples. The probe now waits for the veil to clear and controls to finish fading in.

## Verification

- `tsc -b` and both Vite builds passed. The full Vitest suite passed 383 tests, with 3 skipped. The new tests cover shared configuration without custom colours and a portrait station whose widest lens needs extra distance. No goldens changed.
- The public and private iPhone 13 embed protocol runs passed. Each saw 27 progress messages, submitted zero frames while hidden, switched homes while hidden, drew and previewed one room from a blank plan, saved it, and returned two close events. First reveal took 7.4 ms in public and 17.3 ms in private. See `logs/embed-phone.log` and `logs/embed-private-final.log`.
- The public landing-only journey passed at 360 × 640 and 1440 × 900. The phone used touch swipes. The desktop used the keyboard. All five public homes cycled back to Canyon Modern. The longer 390 × 844 journey passed the landing and first two home switches, then the paced pointer helper hit **Hide controls** during the third switch. Its screenshot shows the restore button and the prior home. Modal controls in paced journeys now use Playwright’s stable-target action. The final 390 × 844 rerun passed all eight checks for opening, cycling through all five public homes, and browser back/forward with no console errors or missing files. See `journey-phone/journey.json` and `journey-switches-final/journey.json`.
- The 360 × 640 sheet script passed all 18 tab and snap checks on the final build. The half snap now gives Exterior and the wheel 199.4 px of picker height, or 55.6% of the sheet. It leaves 44.0% of the scene visible, with two full swatch rows and a 240 px wheel. The 390 × 844 run also passed 19 layout checks with a minimum tab height of 44 px. It verified tap-to-peek, touch snaps and flick, applying a wheel colour, Undo, Redo and Escape with snap restoration. See `sheet-artifact-360/sheet-layout.json`, `sheet-artifact-390/sheet-layout.json` and `sheet-artifact-confirm/sheet-layout.json`.
- Asset scans passed in both builds. Checked the binary headers as well as extensions for WebAssembly. The public build lists five homes, with zero LA Rebuild asset paths. The shipped local-font, script and stylesheet scan passed.
- The before/after photos and the QA screenshots were examined locally. Console warnings about SwiftShader stalled pixel reads occurred under capture. No missing assets or console errors were reported in the completed landing and embed checks.

## Performance

Phone targets from the previous render-budget report are 250 draws and 600,000 triangles for a settled exterior, and 150 draws for a settled room. The captures below use emulated phones at device pixel ratio 1, the low tier and software WebGL. Opening bytes are the sum of uncompressed local responses in a fresh viewer through settlement. Heap is Chromium's JavaScript heap reading, alongside resident texture counts. It excludes GPU allocation.

| Home and viewport | Opening bytes | Exterior draws / triangles | First room draws / triangles | Heap and textures at opening |
| --- | ---: | ---: | ---: | --- |
| Canyon Modern, 360 × 640 | 27,880,064 | 198 / 407,871 | 205 / 384,107 | 149.7 MiB, 326 |
| Canyon Modern, 390 × 844 | Same reused context | 196 / 408,107 | 205 / 383,783 | 149.7 MiB, 327 |
| Aspen, 360 × 640 | 33,981,175 | 210 / 735,351 | 251 / 736,579 | 159.3 MiB, 316 |
| Aspen, 390 × 844 | Same reused context | 207 / 731,499 | 250 / 732,889 | 159.3 MiB, 321 |
| Modern Farmhouse, 360 × 640 | 26,655,487 | 161 / 412,315 | Porch 64 / 120,628 | 92.9 MiB, 253 |
| Modern Farmhouse, 390 × 844 | Same reused context | 161 / 412,363 | Great room 83 / 136,594 | 92.9 MiB, 257 |
| Palisades 694, 360 × 640 | 27,225,309 | 157 / 281,405 | 176 / 293,638 | 104 MiB, 251 |
| Palisades 694, 390 × 844 | Same reused context | 157 / 281,557 | 175 / 291,812 | 104 MiB, 256 |
| Palisades 1118, 360 × 640 | 28,404,498 | 167 / 355,830 | 197 / 370,399 | 132.6 MiB, 281 |
| Palisades 1118, 390 × 844 | Same reused context | 167 / 355,830 | 192 / 359,501 | 132.6 MiB, 286 |

Aspen exceeds the exterior triangle ceiling in these samples. The private 360 px exterior sample also exceeds both ceilings at 348 draws and 667,923 triangles. The 390 px private sample recorded 350 draws and 669,391 triangles. Both private openings transferred 33,227,580 bytes with 262 resident textures. JavaScript heap was 87.5 MiB at 360 and 117.3 MiB at 390. The other measured public exteriors are within both ceilings. Canyon Modern, Aspen, both Palisades homes and the private build exceed the room draw target on the second submitted frame after entering the room. Room probes can still be in progress, so a matched settled-room capture is needed to confirm the size of any budget regression. In the completed switch loop, heap rose from 40.8 MiB at the cold Canyon Modern reveal to 110.7 MiB at the return, and resident texture count rose from 68 to 238. A single loop includes cache warming and leaves long-run memory behaviour open.

At Aspen hero, the 640 × 600 `perf-stages` probe completed on forced integrated medium. The comparison uses the desktop-perf-2 landscape snapshot at the same viewport, tier and DPR. Ratios are current time divided by the reference time.

| Software frame path | Desktop-perf-2 | Current | Time ratio |
| --- | ---: | ---: | ---: |
| Settled frame | 911.7 ms | 1,382.9 ms | 1.52× |
| Moving frame | 855.7 ms | 940.1 ms | 1.10× |
| Forced shadow refresh plus frame | 1,394.1 ms | 1,309.4 ms | 0.94× |
| Mean of six slider steps | 841.2 ms | 891.0 ms | 1.06× |

The moving sample submitted 356 draws and 1,275,447 triangles, compared with 389 draws and 1,177,291 triangles in the reference. At 1280 × 720, `perf-layers` recorded a 6,132.2 ms full frame and a 1,021.5 ms half-resolution frame. The 1280 × 720 `perf-stages` runs were interrupted before emitting a report. Real Edge performance remains open. These software runs include variation from CPU scheduling and shader work. See `logs/perf-stages-small.json`, `logs/perf-layers.json` and `/tmp/cuby-shots/desktop-perf-2/report.md`.

## Artifact size and publish plan

Both production builds were processed locally through the existing artifact conversion and unreferenced-model pruning recipe. Sizes include the generated artifact page. Budgets use decimal MB and count the page toward the 511-file and 256 MB version ceilings. Each publish allows 255 file entries and 64 MB.

| Build | Files including page | Bytes | Version limit |
| --- | ---: | ---: | --- |
| Private | 469 | 189,888,323 | Pass |
| Public | 449 | 182,465,740 | Pass |

The file maps use the contents of `/tmp/cuby-dist/final-qa-1/{private,public}-artifact/`. In each batch, use the build’s `page.html` as the page. The private baseline is the 15:14 UTC manifest from `/home/user/wt/night/published.json`, copied to `publish/private-baseline.json` (SHA-256 `aebb45f10200804019bf911f3aaed10ec2d3ff7b315e6640b695de92cf67a2ab`). The shared manifest was left in place. Each batch below includes the generated `page.html` in addition to the listed file entries.

| Destination | Batch | Changed or added | Removed | Bytes including page | Exact file map under `/tmp/cuby-shots/final-qa-1/publish/` |
| --- | ---: | ---: | ---: | ---: | --- |
| Existing private artifact | 1 of 1 | 15 | 15 | 4,439,896 | `private-artifact-01.json` |
| Fresh public destination, if approved | 1 of 3 | 127 | 0 | 62,640,983 | `public-artifact-01.json` |
| Fresh public destination, if approved | 2 of 3 | 193 | 0 | 63,682,455 | `public-artifact-02.json` |
| Fresh public destination, if approved | 3 of 3 | 128 | 0 | 56,331,340 | `public-artifact-03.json` |

The private update fits in one file map, including the stale hashed chunks as null entries. I replayed all file maps against their baselines and matched the final SHA-256 inventory. Publish only the private build to the existing private artifact. The public plan assumes an empty destination and all three batches must be applied before making it available. For an existing public destination, compute its delta against that destination's own manifest. The maps preserve the content-type overrides from `tools/publish_diff.py`. No deployment, publish, upload or push was performed.
