# QA sweep 2

The headed Chromium journey shares the production server, cross-origin iframe sandbox, CSP and screenshot setup with `tools/view.cjs`. The default profiles are iPhone 13 at low quality and 1600 × 1000 at medium quality. It records a screenshot and outcome per step, console output, CSP violations, unhandled rejections, WebGL context events, long tasks and renderer counters. The switch sequence visits the five other homes and returns to Canyon Modern for the sixth switch.

## Issues

| Where | Severity | Root cause | Fix or status |
| --- | --- | --- | --- |
| Landing carousel | High | Creating the WebGL engine and building scenes behind the static carousel competed with swipe and keyboard input. The desktop baseline timed out at the landing control. | Defer WebGL startup until Explore. This moves scene preparation to the Explore transition. |
| Landing title and Explore | Medium | The title and action changed as soon as the selection changed, while the picture waited for image decoding. | Update the title, description and action from the same decoded home. |
| Share routes and browser history | High | App state read the hash at startup and replaced it on every update. Home switches created no history entries. | Push history entries on explicit home changes and apply valid hash changes, including a changed configuration for the current home. |
| PDF, photo and Sweet Home 3D downloads | High | The save helper returned early in every iframe, including the QA iframe which grants downloads. | Keep the host download API first and use a browser download when the host capability is absent. |
| LA Rebuild brochure | High | Capturing the five stock interiors mutated the live furniture layout. Restoring only the style rebuilt the stock furniture. | Restore the exact original layout after capture. |
| Brochure during home navigation | Medium | An outstanding capture could apply the prior camera or configuration after the home changed. | Cancel invalidated captures and scope restoration to the scene being photographed. |
| Embedded focus after loading | Medium | A deferred focus request ran after user activation expired. Chromium logged a frame permission error. | Check activation on deferred focus calls in the iframe. |
| Landscape navigation dock | Low | The “Walk in” label could wrap and shrink its icon in the flex row. | Keep the label on one line and preserve the icon dimensions. |
| Time panel in short viewports | Low | The floating panel had no height limit relative to the top controls and dock. | Bound its height and allow the panel to scroll. |
| Memory during phone home switches | Observation | Visiting additional homes populates shared asset caches. The sampled texture count grew from 68 to 103 in both builds. | Reported, not fixed. Geometry returned to its opening count, and the raw heap samples cannot distinguish cache growth from unintended retention. |
| Headed playback beyond the opening scene | Verification blocker | The software renderer logged synchronous `ReadPixels` stalls. Playwright timed out after locating visible, enabled controls in several continuous-render runs. | Reported, not fixed. Hardware performance and complete browser coverage require a runner that can sustain the requested profiles. |

## Browser evidence

- Phone landing baseline and initial scene. [Before landing](/tmp/cuby-shots/qa-sweep-2/before-phone/001-landing.png), [patched Explore](/tmp/cuby-shots/qa-sweep-2/after-phone/008-landing-explore.png).
- Delayed Aspen image request. The previous landing showed Aspen's title over Canyon Modern. The patched landing kept Canyon Modern visible until the Aspen image decoded. [Before](/tmp/cuby-shots/qa-sweep-2/landing-image/before.jpg), [after](/tmp/cuby-shots/qa-sweep-2/landing-image/after.jpg).
- Landscape dock, with “Walk in” on a single line in the patched build. [Before](/tmp/cuby-shots/qa-sweep-2/landscape-before/002-phone-landscape-time.jpg), [after](/tmp/cuby-shots/qa-sweep-2/final-landscape/002-phone-landscape-dock.jpg).
- Patched phone landscape controls. [Time](/tmp/cuby-shots/qa-sweep-2/final-landscape/003-phone-landscape-time.jpg), [Design](/tmp/cuby-shots/qa-sweep-2/final-landscape/004-phone-landscape-design.jpg).
- Final landing transitions passed for all six homes on both profiles. Every tested transition took under one second, including the image fade. [Phone log](/tmp/cuby-shots/qa-sweep-2/landing-final-phone/journey.json), [desktop log](/tmp/cuby-shots/qa-sweep-2/landing-final-desktop/journey.json).
- Canyon Modern exported a valid Sweet Home 3D ZIP through the sandboxed iframe and re-imported it as a new home. Browser Back returned to Canyon Modern and Forward reopened the imported home. The focused run logged zero console and page errors. [Export screen](/tmp/cuby-shots/qa-sweep-2/sweethome-history/export.jpg), [archive](/tmp/cuby-shots/qa-sweep-2/sweethome-history/canyon-modern.sh3d), [imported home](/tmp/cuby-shots/qa-sweep-2/sweethome-history/import.jpg), [run log](/tmp/cuby-shots/qa-sweep-2/sweethome-history/run.log).

### Console and memory samples

| Sample | Baseline | Patched |
| --- | --- | --- |
| Phone full-journey console errors | Incomplete. Zero logged before the landing stall. | Incomplete. Zero in the final landing check and the focused landscape check. |
| Desktop full-journey console errors | Incomplete. Zero logged before the landing stall. | Incomplete. Zero through the six landing transitions. |
| Phone after six switches | 130.2 MiB JS heap, 40 geometries, 103 textures, 32 programs. | 95.9 MiB JS heap, 40 geometries, 103 textures, 32 programs. |
| Desktop after six switches | Unmeasured. The opening scene recorded 59.4 MiB, 46 geometries, 88 textures and 41 programs before the first switch stalled. | Unmeasured. The focused switch run timed out waiting for an opening scene frame. |

The phone samples start in the 3D scene and use Lavapipe with a 12-second draw cadence. The baseline used pointer input and per-step screenshots. The patched sample invoked the same Next home control directly and sampled each scene without screenshots after the pointer run stalled. The starting heaps were 63.7 and 64.5 MiB. Both final frames drew 65 calls and 71,983 triangles, and both switch samples logged zero console errors. The JS heaps are unforced snapshots and include caches. The sampling differences and single passes prevent attributing the heap change to a fix. [Phone baseline measurements](/tmp/cuby-shots/qa-sweep-2/switches-before/journey.json), [patched phone measurements](/tmp/cuby-shots/qa-sweep-2/switch-metrics-after-phone/memory.json).

Recorded segments produced no CSP violations, unhandled rejections or WebGL context-loss events. An intermediate phone run captured one focus permission error before the focus fix. The baseline desktop logged a long task of about 142 seconds. A separate baseline phone pilot measured 0.5 FPS in a short software GL sample. Comparable patched FPS, full runs and dynamic visual checks for flicker and lightmap fallback remain unverified. [Desktop baseline measurements](/tmp/cuby-shots/qa-sweep-2/switch-metrics-before-desktop/memory.json), [patched desktop timeout log](/tmp/cuby-shots/qa-sweep-2/switch-metrics-after-desktop/run.log).

## Verification

- `npx tsc -b` and the production Vite build passed.
- Vitest passed 97 tests across the brochure, deferred focus, file saves, share state, presentation data, editor operations, Build/Buy, Sweet Home 3D, lightmaps and photo settings suites.
- No goldens regenerated. LA Rebuild style data and furniture assets were left alone.

The complete runner can be invoked with either profile. Omit `--phone` for desktop. Use `--lightmaps-off` to exercise the renderer fallback.

```sh
xvfb-run -a -s '-screen 0 1600x1000x24' node tools/qa-journey.cjs \
  --dist /tmp/cuby-dist/qa-sweep-2-verified --out /tmp/cuby-shots/qa-sweep-2/phone --phone
```
