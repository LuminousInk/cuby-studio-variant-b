# Final QA 2

Baseline was main at `a8065c0`. The public and private Vite production builds ran locally under the artifact harness’s sandbox and CSP. Phone checks used touch-enabled Chromium emulation and desktop checks used Chromium with software WebGL. Captures and raw results are under [final-qa-2](/tmp/cuby-shots/final-qa-2). Private data and screenshots stayed local.

| Check | Result | Evidence |
| --- | --- | --- |
| TypeScript and production builds | **Pass.** Both variants built. | [Public build](/tmp/cuby-shots/final-qa-2/logs/build-public.log), [private build](/tmp/cuby-shots/final-qa-2/logs/build-private.log) |
| Artifact guard | **Pass.** Public has 360 files and 183,495,861 asset bytes. Private has 382 files and 191,116,041 asset bytes. Both are below 450 files and 256,000,000 bytes. | [Package scan](/tmp/cuby-shots/final-qa-2/logs/artifact-scan.json) |
| Public isolation and WASM files | **Pass.** Zero private data asset paths, private description fingerprints or private markers inside public model archives. The public `laRebuildStyles` JS chunk is a 406-byte stub. The 57 archives and 103 standalone model files expand to the same 527 model records in both builds. The generic model names referenced by the private styles resolve to standalone models in both builds. No WASM extensions or binary headers in either artifact. | [Package scan](/tmp/cuby-shots/final-qa-2/logs/artifact-scan.json) |
| Public 412 × 915 landing and switching | **Pass.** Touch-swiped the full carousel, opened Explore, switched through five homes, and went back and forward in browser history. Zero console errors, page errors or missing assets in this run. | [Journey](/tmp/cuby-shots/final-qa-2/public/journey-412/journey.json), [portrait hero](/tmp/cuby-shots/final-qa-2/public/smoke-412x915/landing-woodland-modern.jpg) |
| Public 360 × 640 | **Pass for sampled flow.** All five portrait heroes loaded on swipe. Canyon Modern passed Explore, idle and wake, Walk in, Kitchen, Primary Suite, Plan, all eight Design tabs, the wheel and three snaps, copy and DXF download. After returning to the landing, two switches passed. Zero console errors or missing assets. | [Smoke results](/tmp/cuby-shots/final-qa-2/public/smoke-360x640-final/results.json), [Design](/tmp/cuby-shots/final-qa-2/public/smoke-360x640-final/woodland-modern-design.jpg) |
| Private 412 × 915 | **Pass for sampled flow.** All six portrait landing images loaded on swipe. LA Rebuild opened through Explore. Walk in, the Kitchen and Galley views, Plan, all eight Design tabs, the wheel, the three snaps, and Share and export worked. The real DXF download contained a valid section header. Returning to the landing and switching twice also passed. Zero console errors or missing assets. | [Private evidence folder](/tmp/cuby-shots/final-qa-2/private/smoke-412x915) |
| App targets and chrome | **Pass for the sampled main chrome.** At 360 × 640 and 412 × 915 the header controls were at least 44 × 44 px, the dock buttons were 48 × 46 px, all four labels fit, and the document had zero horizontal overflow. A scene tap restored the idle chrome. The header, dock and Design sheet used neutral grey glass and white Chakra Petch. **Fail for export targets.** The four existing Share and export buttons measured 40 px tall. | [360 px exterior](/tmp/cuby-shots/final-qa-2/public/smoke-360x640/woodland-modern-exterior.jpg), [Chrome and export measurements](/tmp/cuby-shots/final-qa-2/private/smoke-412x915/results.json) |
| Public 1440 × 900 viewer | **Pass for opening.** Canyon Modern rendered at medium in the production iframe, with zero console errors or missing assets. The opening screenshot predates completed landscape streaming. | [View harness](/tmp/cuby-shots/final-qa-2/public/desktop-view/woodland-modern-exterior.json) |
| UI footprint at 390 × 844 and 1440 × 900 | **Pass.** The harness captured Canyon Modern in Exterior, Walk in, Plan, Design, Present and Tour. The awake chrome occupied 6.9% of the phone viewport and 1.8% of the desktop viewport in the three navigation modes. | [Metrics](/tmp/cuby-shots/final-qa-2/public/ui-footprint/after/footprint.json), [phone Design](/tmp/cuby-shots/final-qa-2/public/ui-footprint/after/phone-design.png), [desktop Design](/tmp/cuby-shots/final-qa-2/public/ui-footprint/after/desktop-design.png) |
| Interior geometry | **Pass.** 20 packages, 0 errors, 0 floating flags, 55 warnings. Aspen had 28, Modern Farmhouse had 12 and LA Rebuild had 15. Warnings were close-clearance and orientation flags. | [Interior validator with view results](/tmp/cuby-shots/final-qa-2/private/interior-with-views/interior-validation.md) |
| Empty-view audit | **Pass.** Zero flags across 864 rendered samples at 390, 412 and 1440 px. Counts were Canyon Modern 0/120, Aspen 0/270, Modern Farmhouse 0/135, LA Rebuild 0/195, Palisades 694 0/54 and Palisades 1118 0/90. | [Station audit](/tmp/cuby-shots/final-qa-2/private/empty-view/empty-view.md) |
| Low phone budget | **Pass.** All six homes met the 250-draw and 600,000-triangle exterior ceilings and the 150-draw room ceiling. | [Low-tier probe](/tmp/cuby-shots/final-qa-2/logs/budget-low.log) |
| Medium phone budget | **Fail for Aspen.** It exceeded all three ceilings at 268 draws and 822,442 triangles in the exterior and 155 draws inside. Its previous measured room was 149 draws. The other five homes stayed within budget. | [Medium-tier probe](/tmp/cuby-shots/final-qa-2/logs/budget-medium.log) |
| Home-switch memory | **Pass within the 10% guard.** Ten switches through five homes completed. Same-home warm laps increased retained JS heap by 3.4–6.0% and resident texture count by 2.7–3.7%. | [Ten-switch run](/tmp/cuby-shots/final-qa-2/private/switch-memory-retry/switches.json) |
| Design sheet | **Pass.** All tabs and the wheel fit at the half and full snaps at 360, 390 and 412 px. At half snap, the wheel's picker occupied 55.6%, 66.4% and 69.0% of the sheet, with 44.0% of the scene exposed. The 1440 px side sheet passed with 72.2% of the scene exposed. | [360 px measurements](/tmp/cuby-shots/final-qa-2/public/sheet-layout/sheet-layout.json), [412 px retest](/tmp/cuby-shots/final-qa-2/public/sheet-layout-412x915/sheet-layout.json), [desktop retest](/tmp/cuby-shots/final-qa-2/public/sheet-layout-1440x900/sheet-layout.json) |
| Website Studio entry tabs | **Fixed.** Link heights went from 34 px in the phone header and 36 px elsewhere to 44 px in both locations. Both links navigated to `/studio/` at 360, 390, 412 and 1440 px. | [Before and after](/tmp/cuby-shots/final-qa-2/site-tabs-before-after.jpg), [retest](/tmp/cuby-shots/final-qa-2/logs/site-retest-headless.log) |
| Website `/studio/` | **Pass.** The 360 × 640, 390 × 844 and 412 × 915 layouts loaded their hero and collection data without document overflow. | [360 px](/tmp/cuby-shots/final-qa-2/site/360x640-studio.jpg), [390 px](/tmp/cuby-shots/final-qa-2/site/390x844-studio.jpg), [412 px](/tmp/cuby-shots/final-qa-2/site/412x915-studio.jpg) |
| Steel 3D figure | **Pass for playback.** All eight scroll stages played on the 390 × 844 touch viewport and at 1440 × 900. The only error during desktop playback was the host page’s unrelated Vanilla Tilt request. | [Phone](/tmp/cuby-shots/final-qa-2/site/390x844-steel-8.jpg), [desktop](/tmp/cuby-shots/final-qa-2/site/1440x900-steel-8.jpg) |
| Website asset loading | **Fail.** The local static tree is missing `vendor/granim.min.js` and `vendor/vanilla-tilt.min.js`. The footer and desktop scroll path logged 404s for these optional effects. The bundle references other optional vendor files absent from the static tree. | [Phone log](/tmp/cuby-shots/final-qa-2/site/390x844.json), [desktop log](/tmp/cuby-shots/final-qa-2/site/1440x900.json) |
| Focused unit tests | **Pass.** 25 tests for furniture archives, landing work scheduling, idle chrome and state. | [Vitest](/tmp/cuby-shots/final-qa-2/logs/vitest.log) |

## Smoke matrix coverage

Repeated software-WebGL timeouts left the full home-by-viewport matrix open. The journeys used the normal Explore and scene controls. To return to the landing, the probe reopened the artifact entry and then switched homes twice. The footprint and sheet probes supplement the end-to-end journeys.

| Viewport | Public production build | Private production build |
| --- | --- | --- |
| 360 × 640 | All landing heroes and Canyon Modern through DXF export. | All six portrait heroes and LA Rebuild through DXF export, with Kitchen and Primary Suite. The return to landing and two switches passed. [Private evidence](/tmp/cuby-shots/final-qa-2/private/smoke-360x640-final/results.json) |
| 390 × 844 | All landing heroes and Aspen through DXF export, with Kitchen and Primary Suite. Canyon Modern navigation and Design footprint. Touch-driven sheet snaps and colour changes passed. [Aspen evidence](/tmp/cuby-shots/final-qa-2/public/smoke-390x844-final/results.json) | All landing heroes and Palisades 694 through DXF export, with Kitchen and Bedroom. [Private evidence](/tmp/cuby-shots/final-qa-2/private/smoke-390x844-final/results.json) |
| 412 × 915 | All landing heroes and home switches. Canyon Modern, Aspen, Palisades 694 and Palisades 1118 passed through DXF export. Modern Farmhouse passed Walk in, two rooms and Plan, then passed Design and export in an isolated retest. | All landing heroes and LA Rebuild through DXF export, including two further switches. The first run sampled the Kitchen and Galley room-menu views. The Primary Suite retest hit its timeout during Walk in. |
| 1440 × 900 | All five landing images and the Canyon Modern navigation and Design footprint. A low-tier controls replay passed Walk in, Kitchen, Primary Suite, Plan, Design and DXF export. The replay paused scene redraws after opening to isolate input and camera state. [Controls replay](/tmp/cuby-shots/final-qa-2/public/smoke-1440x900-controls/results.json) | All six landing images, LA Rebuild's settled exterior, and chrome fade and wake passed at medium. That run ended during Walk in. The low-tier retry passed Walk in, Kitchen, Primary Suite, Plan, all Design tabs, and DXF export. [Medium exterior](/tmp/cuby-shots/final-qa-2/private/smoke-1440x900-final/la-rebuild-exterior.jpg), [low-tier retry](/tmp/cuby-shots/final-qa-2/private/smoke-1440x900-low-retry/results.json) |

[Canyon Modern at 412 × 915](/tmp/cuby-shots/final-qa-2/public/smoke-412x915-final/woodland-modern-contact-sheet.jpg) · [Settled exteriors](/tmp/cuby-shots/final-qa-2/public/412x915-exteriors.jpg)

## Phone render budget

390 × 844, DPR 1, settled production build. Each cell gives draw calls and triangles for one frame. The five public homes were measured alongside LA Rebuild in the private build. Model records are identical across builds.

| Home | Low exterior | Low walk | Medium exterior | Medium walk |
| --- | ---: | ---: | ---: | ---: |
| Canyon Modern | 177 / 411,207 | 65 / 129,363 | 226 / 578,410 | 94 / 182,632 |
| Aspen | 210 / 532,310 | 123 / 382,981 | **268 / 822,442** | **155** / 451,082 |
| Modern Farmhouse | 146 / 376,843 | 69 / 111,660 | 195 / 531,377 | 102 / 181,691 |
| LA Rebuild | 137 / 285,115 | 96 / 175,589 | 179 / 404,402 | 126 / 253,223 |
| Palisades 694 | 141 / 238,162 | 72 / 123,541 | 193 / 382,487 | 106 / 194,456 |
| Palisades 1118 | 144 / 273,299 | 82 / 127,446 | 194 / 448,816 | 114 / 196,056 |

## Design sheet checks

The short-screen wheel measures 240 px wide, and Design tabs measure 44 px high. Isolated runs completed the target sizes after the combined layout run stalled. The 390 × 844 run passed 19 measurements and four interaction checks, including touch snaps, wheel drag, Undo and Redo, and snap restoration after Escape. The 360 px public and 412 px private touch journeys also passed all three snaps. [390 px interaction retest](/tmp/cuby-shots/final-qa-2/public/sheet-layout-390/sheet-layout.json)

## Owner phone risks

- Emulation verifies CSS viewport and touch flow. The Galaxy’s GPU, browser settings, device pixel ratio and thermal behavior need a physical run. The desktop browser in this pass was Chromium.
- Aspen on medium had the largest frame cost. The low tier stayed within budget for both views.
- The five settled public exteriors at 412 × 915 showed continuous ground textures without obvious block pixelation. Portrait framing makes Canyon Modern and Aspen small. Canyon Modern shows distinct nearby grass tufts, while Aspen's broad foreground reads flatter. [Settled exteriors](/tmp/cuby-shots/final-qa-2/public/412x915-exteriors.jpg)

The site CSS edit is local. No deployment, upload, pushes, panorama or still regeneration, or golden updates were performed.
