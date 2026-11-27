# Cuby Studio QA sweep

Baseline `30cd048` and the worktree production build were exercised in headed Chromium in the artifact's cross-origin iframe with its CSP. The scene matrix is five homes and 40 named viewpoints at 12 h, 17.5 h and 22 h on phone low and desktop high. The capture directory is `/tmp/cuby-shots/qa-sweep`. The frame and console records are the `capture.jsonl` files next to the images. Captures use reduced-motion navigation and a reduced drawing buffer under software GL. The capture runner sets exposure to its steady-state target before rendering. Short software frame samples reflect host contention and give no phone-hardware FPS estimate.

## Capture coverage

| Home | Phone low at 12 h | Phone low at 17.5 h | Phone low at 22 h | Desktop high images |
| --- | ---: | ---: | ---: | ---: |
| Canyon Modern | 9 | 9 | 9 | 0 of 27 |
| Aspen | 9 | 9 | 9 | 0 of 27 |
| L.A. Rebuild | 9 | 9 | 9 | 0 of 27 |
| Palisades 694 | 6 | 6 | 6 | 0 of 18 |
| Palisades 1118 | 7 | 7 | 7 | 0 of 21 |
| Total | 40 | 40 | 40 | 0 of 120 |

The phone images were reviewed in labeled contact sheets, with originals opened for suspect details. The same sheets were submitted to `gemini-qa` using its Flash Lite fallback. Its output is under `/tmp/cuby-shots/qa-sweep/gemini`. The sweep verified label collisions, obscured cameras, foliage and rock intrusion, bright interior joins and washed-out night interiors. A still image could not distinguish interrupted thin cables and shimmering edges from aliasing, so there is no confirmed z-fighting diagnosis.

Phone feature evidence includes [live Plan](/tmp/cuby-shots/qa-sweep/verified/phone-low/woodland-modern/plan.png), the [editor](/tmp/cuby-shots/qa-sweep/verified/phone-low/aspen/editor.png), the [collection](/tmp/cuby-shots/qa-sweep/verified/phone-low/woodland-modern/collection.png) and the [photo panel](/tmp/cuby-shots/qa-sweep/photo-release/phone-low/woodland-modern/photo-panel.png). The live desktop-high runs reached scene readiness in several attempts and repeatedly stalled on rendering or image readback. Fresh photo preview verification also stalled. The earlier [desktop photo preview](/tmp/cuby-shots/ux-motion/desktop-photo-tracing.png) and [phone photo preview](/tmp/cuby-shots/ux-motion/phone-photo-tracing.png) were reviewed as reference evidence.

## Fixed in this worktree

| Issue | Change | Evidence |
| --- | --- | --- |
| Wide exterior views cropped the ends of the house in portrait | Front, Aerial and Aspen Walk-out fit the wall and roof bounds with a horizontal margin. The authored viewing direction stays fixed. | [Canyon Front before](/tmp/cuby-shots/qa-sweep/before/phone-low/woodland-modern/front-12.png) · [Canyon Front after](/tmp/cuby-shots/qa-sweep/verified/phone-low/woodland-modern/front-12.png) · [Aspen Walk-out before](/tmp/cuby-shots/qa-sweep/before/phone-low/aspen/hero-12.png) · [Aspen Walk-out after](/tmp/cuby-shots/qa-sweep/verified/phone-low/aspen/hero-12.png) |
| Canyon Modern Kitchen centered on the seating area | The authored camera now aims along the island toward the kitchen work area. | [Before](/tmp/cuby-shots/qa-sweep/before/phone-low/woodland-modern/kitchen-12.png) · [After](/tmp/cuby-shots/qa-sweep/final/phone-low/woodland-modern/kitchen-12.png) |
| L.A. Rebuild Deck opened on a wall | Moved the viewpoint onto the covered platform and aimed it across the seating. | [Before](/tmp/cuby-shots/qa-sweep/before/phone-low/la-rebuild/deckwalk-12.png) · [After](/tmp/cuby-shots/qa-sweep/verified/phone-low/la-rebuild/deckwalk-12.png) |
| Palisades 694 Porch and Palisades 1118 Terrace looked through olive branches | Repositioned the exterior cameras to clear the canopies. | [694 before](/tmp/cuby-shots/qa-sweep/before/phone-low/desert-694/porch-12.png) · [694 after](/tmp/cuby-shots/qa-sweep/release/phone-low/desert-694/porch-12.png) · [1118 before](/tmp/cuby-shots/qa-sweep/before/phone-low/desert-1118/terrace-12.png) · [1118 after](/tmp/cuby-shots/qa-sweep/release/phone-low/desert-1118/terrace-12.png) |
| Palisades 694 Bedroom framed a partition | The new viewpoint looks across the bed from the west side of the room. | [Before](/tmp/cuby-shots/qa-sweep/before/phone-low/desert-694/bedroom-12.png) · [After](/tmp/cuby-shots/qa-sweep/pose-check/phone-low/desert-694/bedroom-12-west.png) |
| Palisades 1118 Primary opened in the hall and framed the door jamb | Moved the viewpoint inside the suite, centered on the bed. | [Before](/tmp/cuby-shots/qa-sweep/before/phone-low/desert-1118/primary-12.png) · [After](/tmp/cuby-shots/qa-sweep/release/phone-low/desert-1118/primary-12.png) |
| Live Plan labels collided, and the viewpoint strip covered the bottom rooms | Plan keeps separate label rectangles and gives large rooms priority at the fit zoom. The navigation dock leaves the lower rooms clear. | [Before](/tmp/cuby-shots/qa-sweep/before/phone-low/woodland-modern/plan.png) · [After](/tmp/cuby-shots/qa-sweep/final/phone-low/woodland-modern/plan.png) |
| Narrow editor room labels ran into neighboring square-footage labels | The editor draws the area when it fits the room's available label width. Zooming in makes more areas fit. | [Before](/tmp/cuby-shots/qa-sweep/before/phone-low/woodland-modern/editor.png) · [After](/tmp/cuby-shots/qa-sweep/final/phone-low/woodland-modern/editor.png) |
| Aspen's editor level control clipped at the right edge on phone | The editor tabs can wrap, leaving the whole selector inside the panel. | [Before](/tmp/cuby-shots/qa-sweep/before/phone-low/aspen/editor.png) · [After](/tmp/cuby-shots/qa-sweep/verified/phone-low/aspen/editor.png) |
| Phone viewpoint navigation could retain a previous strip scroll position | The viewer keeps the current chip in view when a home, navigation mode or selected view changes. Returning to Exterior after scrolling the Walk strip reduced the clipped part of Terrace from 66 px to 0 px. | [Before](/tmp/cuby-shots/qa-sweep/strip-before.log) · [After](/tmp/cuby-shots/qa-sweep/strip-final-evidence.log) |
| The renderer emitted the Three.js deprecated Clock warning | Engine uses Three.js Timer with a per-frame update and visibility handling. | [Before browser log](/tmp/cuby-shots/qa-sweep/before/phone-low/capture.jsonl) · [After browser log](/tmp/cuby-shots/qa-sweep/final/phone-low/capture.jsonl) |

Twelve [side-by-side comparisons](/tmp/cuby-shots/qa-sweep/comparisons) are available. The 694 Bedroom comparison uses the tested camera pose that was then saved into the home spec. Browser logs for the completed live phone matrix recorded zero CSP violations. The photo dependency emitted its own deprecation and shader-compile warnings.

## Phone-low draw comparison

These are draw totals across passes for the recorded frame outside a shadow or probe refresh. Moving a camera can change which geometry survives culling.

| Phone-low view at 12 h | Draw calls before → after | Triangles before → after |
| --- | ---: | ---: |
| Canyon Modern Front | 179 → 186 | 371,307 → 382,151 |
| Canyon Modern Aerial | 187 → 191 | 381,733 → 388,419 |
| Canyon Modern Kitchen | 86 → 73 | 231,520 → 224,073 |
| Canyon Modern Plan at 17.5 h | 179 → 179 | 391,371 → 391,371 |
| Aspen Walk-out | 239 → 273 | 644,287 → 697,881 |
| L.A. Rebuild Deck | 79 → 71 | 177,304 → 163,582 |
| Palisades 694 Porch | 133 → 140 | 249,487 → 248,761 |
| Palisades 694 Bedroom | 68 → 64 | 156,265 → 147,454 |
| Palisades 1118 Terrace | 174 → 158 | 374,371 → 333,677 |
| Palisades 1118 Primary | 85 → 79 | 214,968 → 198,641 |

The wider Aspen Walk-out exposes more geometry and now exceeds both phone-low draw targets. The performance brief includes the broader Aspen overages and this framing tradeoff. The baseline Canyon Front harness reported 0.1 FPS under shared software GL. The matching repeat failed to produce a result, so the table uses the comparable frame geometry counts.

## Follow-up briefs

- [Interior light seams and overexposed night rooms](followup-light-seams.md). Check shadow bias against shell-joint occlusion, then tune practical light and exposure independently.
- [Hillside grading and site context](followup-site-context.md). The broad terrain-to-ocean transition and weak near-house ground contact are easiest to inspect in Canyon Modern and Aspen Aerial.
- [Compact bathroom clearances](followup-compact-baths.md). Existing lint reproduces specific fixture intersections and blocked circulation beyond the named camera stops.
- [Aspen phone render budget](followup-mobile-render-budget.md). Entry, Deck and Aerial exceed the low-tier exterior budget. Room changes also produce probe-refresh spikes.
- [Storey selection in live Plan](followup-multilevel-plan.md). Aspen projects lower-level labels over upper geometry. The editor already has separate floor drawings.
- [Desktop capture and photo verification](followup-qa-desktop-capture.md). Hardware readback is needed to finish the graphics-heavy runs in the artifact configuration.

## Verification

- The full Vitest run passed 130 tests with one skipped. The final production build and `npx tsc -b` passed. The final camera pass also passed all 14 targeted home, tour and geometry tests.
- Changes are in `engine/Engine.ts`, `nav/Navigator.ts`, `model/spec.ts`, the five home spec files, `ui/App.tsx`, `ui/styles.css` and `editor/planDrawing.ts` under `live/src/`. The changes reuse the existing Three.js, React and Konva packages. The house geometry goldens passed unchanged.
