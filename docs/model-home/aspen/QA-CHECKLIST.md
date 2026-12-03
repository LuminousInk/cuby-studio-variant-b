# Aspen QA checklist

Status: blank review template. No generated images were reviewed and no site run was performed while writing this file. Budgets and tolerances are review targets, not measured results, unless a source is named. All drawing values below come from `plan.json`, `rooms.json`, `AREAS.md`, `SHOTLIST-ASPEN.md` and `E01-REPORT.md`.

Use this file for every image review and every site QA pass. Mark each line `PASS`, `FAIL` or `N/A`, and record the evidence path. A single `FAIL` on a drawing fact blocks sign-off for that stage or shot.

## 1. Review setup

- View at 100% at 1920 x 1080 (or the 2048 x 1152 clay capture size). Do not review from a downscaled thumbnail.
- Put the generated image beside the named sheet and the named clay anchor. Check camera and crop against the clay anchor before checking detail.
- Camera lock threshold: roofline, deck edge or terrain silhouette should sit within 1% of frame width of the anchor. A larger shift is a `FAIL` (review threshold, not a drawing dimension).
- Check that text, labels and dimensions are not invented. Generated images must not add room labels or dimension strings.
- Fail any image that introduces a new story, a pitched gable, a shifted roof step, a changed ADU angle, an altered deck perimeter or a new opening.
- Save each review image or crop under a local review folder. Do not edit tracked files.

## 2. Fixed drawing facts

| Item | Required value | Source |
|---|---|---|
| Main roof high | +15'-7" | A102, A104 |
| Main roof low | +14'-3" | A102, A104 |
| Garage roof | +13'-0" | A102, A104 |
| ADU roof | +14'-3" | A104 |
| Lower roof | -0'-8" | A102, A104 |
| First floor finish | +0'-0" | A104 |
| ADU floor finish | +0'-0" | A104 |
| Grade | -1'-0" | A102, A104 |
| Lower floor finish | -9'-2" | A102 |
| Roof form and slope | Flat shed planes, 0:12, stepped | A103 |
| Garage bays | 4 | A101, A104 |
| ADU rotation | 20 degrees from main house | A101, A103 |
| Deck area | 1,181 SF | A101 |
| ADU area | 526 SF = Living 267 + Bedroom #4 199 + Bathroom #3 60 | A101, rooms.json |
| Lower rooms | Bedroom #5 519 SF, Bedroom #6 519 SF, WC #1 16 SF, WC #2 16 SF | A102, rooms.json |
| Wall cladding | Dark insulated metal wall panel and cedar-orange flexible stone finish on magnetic backing | A102, A104 |

Pass if every visible value agrees. If a height cannot be read from the view, mark `N/A` and note the view.

## 3. Opening census

Count openings on the sheet first, then count them on the image. Do not assume a count from this table where it says "record from sheet".

| Element | Required count and position | Source | Result |
|---|---|---|---|
| West garage doors | 4 solid doors; no glazed strip across the top | A104; E01 notes the model adds a glazed strip |  |
| East great room | 1 slider with matching transom; continuous glazing, no cedar band between slider and transom | A102; E01 notes the model adds a cedar band |  |
| East lower suite fronts | 3 similarly sized openings on each suite front, 6 total, above a continuous base; covered opening between the suites | A102; E01 |  |
| South wing | 1 narrow window | A102, A104 |  |
| North lower return | 1 narrow glazed opening in the exposed lower return | A104 |  |
| ADU long side | 1 short two-pane window, not a tall transomed window | A104; E01 |  |
| North office and gym | Count and positions exactly as A104/A105; record the count before review | A104, A105 |  |
| Any other opening | None unless shown on the named sheet | A101-A105 |  |

Pass if count, size, spacing, sill and head align with the sheet, and no opening is added, deleted or moved.

## 4. Stage review

| Stage | Pass criteria | Result |
|---|---|---|
| Blueprint | Trace first and lower floor perimeters, the turned ADU, the deck outline and roof breaks from A101/A102/A104/A105. Linework only. No fabricated dimensions, room labels or plan lines. |  |
| Foundation | Datums +0'-0" and -9'-2", grade -1'-0", drawn deck support and downhill grade break. No flat lot, no invented pier count, footings or retaining walls. Reference is UNVERIFIED. |  |
| Frame | Drawn roof, wall, opening and deck outlines. Lower suites sit under the upper footprint. No timber framing, invented steel spans or inferred connections. Reference is UNVERIFIED. |  |
| Wrap | Envelope and opening outlines at the wrap stage. Deck and lower-level relationship fixed. Approved wrap reference required. Reference is UNVERIFIED. |  |
| Cladding | Only the cladding zones called out on A102/A104. Dark metal and cedar-orange stone split exactly as drawn. Panel boundaries align with glazing. No new cedar zones. No changed openings. |  |
| Finished | All fixed facts in section 2 and the opening census in section 3 pass. Deck is 1,181 SF with no projecting stair. ADU is turned 20 degrees. Lower level is present and correct. No extra stories or gables. |  |
| Landscaped | Simple sloping ground from A104/A105. Upper grade, break to the lower terrace and ground below the deck. No added plantings, pool, court, putting green, fire pit, paths or walls. Site options stay in the editors, not in this still. |  |

## 5. Shot review

Each shot is an edit of the named anchor. Check camera and crop first, then the listed facts.

| Shot | Anchor and sheets | Must pass | Result |
|---|---|---|---|
| 01 West elevation | `01-west-elevation.png`; A101, A104 | Street entry block. 4 solid garage doors. Stepped roofline. Dark metal zones and cedar-orange stone at the garage. ADU at the opposite end, turned 20 degrees. Roof heights read correctly. No extra story or gable. |  |
| 02 North elevation | `02-north-elevation.png`; A104, A105 | Office and gym glazing match the sheet count and positions. Garage end and deck-side return correct. 1 narrow glazed opening in the exposed lower return. Grade break below the deck. |  |
| 03 East elevation | `03-east-elevation.png`; A102, A105 | Great-room slider and transom as one continuous glazed assembly. No cedar band. 3 similarly sized openings on each lower suite front, 6 total, above continuous bases. Covered central opening. Deck sits between the wings. |  |
| 04 South/downhill elevation | `04-south-downhill-elevation.png`; A102, A104, A105 | Dark metal south wing. 1 narrow window. Exposed lower massing and grade break correct. Plantings or the ADU must not hide a geometry error. |  |
| 05 Southeast aerial | `05-southeast-aerial.png`; A101-A105 | Stepped 0:12 roof planes with main high +15'-7", main low +14'-3", garage +13'-0". ADU flat roof +14'-3" and 20-degree turn. Lower suites, deck and roof steps read together. No shifted roof step. |  |
| 06 Deck wide | `06-deck-wide.png`; A101, A104, A105 | Deck uses the A101 perimeter and 1,181 SF extent. Railing, dining setting, 2 loungers and square spa in A101 positions. Great-room slider behind. No projecting deck-to-grade stair. |  |
| 07 Entry/foyer | `07-entry-foyer.png`; A101 | Looking inward from foyer to great room. Laundry and powder-room partitions, coat closet and foyer opening in A101 positions. No moved wall. |  |
| 08 Great room | `08-great-room-kitchen.png`; A101, A102 | Side kitchen, living and dining zones. Slider and transom behind. Sectional and chair grouping match the A101 symbol. No invented fixtures or extra furniture. |  |
| 09 Kitchen island | `09-kitchen-island.png`; A101; edit of 08 | Island footprint and orientation from A101. 4 seats on the great-room side. Adjacent kitchen run matches shot 08. Same kitchen, same finishes. |  |
| 10 Lower bedroom | `10-lower-suite-bedroom.png`; A102 | Bedroom #6 with bed and stair on the adjacent wall in A102 positions. Lower floor finish -9'-2". No moved stair or invented opening. |  |
| 11 ADU exterior | `11-adu-exterior.png`; A101, A103, A104 | ADU turned 20 degrees from the main house. Own flat roof at +14'-3". Cedar-orange stone in the drawn zones. Short two-pane side window from A104, not a tall transom. No extra story. |  |
| 12 Lower terrace | `12-lower-terrace.png`; A101, A102, A104, A105 | Covered terrace between the lower suite returns beneath the deck. Visible deck support and lower suite walls in A102/A105 positions. Downhill ground at the walkout level. No invented columns. |  |

The stage stills `aspen-blueprint`, `aspen-foundation`, `aspen-frame`, `aspen-wrap`, `aspen-cladding`, `aspen-finished` and `aspen-landscaped` are covered by section 4. The four interior stills are shots 07-10 above.

## 6. Site QA

Run these against `site/modelhome/` on localhost only. Record browser, viewport and date.

| Check | Method | Pass threshold | Result |
|---|---|---|---|
| Mobile at 375 px | Device toolbar at 375 x 812. Check page width and every section. | `document.documentElement.scrollWidth <= window.innerWidth`. No horizontal scroll, clipped text or overflowing chip row. 16 px side gutters hold. |  |
| No horizontal scroll at 320 px | Same check at 320 px as a stress case. | No horizontal scroll. Content reflows. |  |
| Keyboard navigation | Reload, press Tab only. Then use Enter, Space, arrow keys and Escape. | Skip link is first and works. Every chip and select is reachable. Enter or Space selects a chip. `aria-pressed` updates. Focus ring is visible. No focus trap. |  |
| Reduced motion | Emulate `prefers-reduced-motion: reduce`, then scroll the build and change a swatch. | Scrubber shows stills, not animation. No auto style cycle or parallax. Fade is 140 ms or less. Select still changes the stage. |  |
| Image weight per stage | Sum files in the stage asset folder. Measure bytes, not estimates. | Desktop transition set <= 4.5 MB warn / 3.0 MB target. Mobile set <= 1.5 MB warn / 1.0 MB target. Single frame <= 80 KB warn / 40 KB target desktop, <= 40 KB warn / 18 KB target mobile. Stage still <= 250 KB. |  |
| First load | DevTools Network, cache disabled, 4G throttle. | Initial payload <= 6 MB. First-load media <= 1 MB desktop / 0.7 MB mobile. Hero is never blank. |  |
| Scrubber frame counts | Count frame files and compare with the stage manifest. | Transition 48 desktop / 24 mobile. Fly-through 72 desktop / 36 mobile. Hard cap 150. Count equals file count. First and last frames match the stage stills. No duplicated frames when the source has fewer frames. |  |
| Swatch swap performance | Click 10 chips quickly in one group while recording a performance trace. | Selection acknowledged in <= 150 ms. New image painted in <= 300 ms desktop / <= 500 ms mobile on localhost. No layout shift. Final state is the last click. No more than 1 request in flight per group. Missing image shows fallback color and message. |  |
| No external requests | DevTools Network; also run `node site/modelhome/check.mjs`. | All requests same-origin. No http or https URL. Check script passes. |  |
| Console health | Load, scroll, change every swatch, resize to 375 px. | No console errors or unhandled rejections. Load error message stays hidden. |  |
| Reduced data / offline | Reload with network offline after first load. | Page still shows fallback colors and text. No blank panels. |  |

Budget values: KB and MB are decimal (1 KB = 1,000 bytes, 1 MB = 1,000,000 bytes). The frame-count and weight targets come from the media pipeline brief (T04) and are UNVERIFIED until real frames are measured.

## 7. Sign-off

No area is signed off while it has a `FAIL` or a required reference is missing.

| Area | Reviewer role | Date | Result | Evidence or note |
|---|---|---|---|---|
| Drawing facts and opening census | Architecture reviewer |  | PASS / FAIL / HOLD |  |
| Stage stills | Art director |  | PASS / FAIL / HOLD |  |
| Exterior shots 01-06, 11-12 | Art director |  | PASS / FAIL / HOLD |  |
| Interior shots 07-10 | Art director |  | PASS / FAIL / HOLD |  |
| Site mobile and keyboard | Front-end reviewer |  | PASS / FAIL / HOLD |  |
| Reduced motion and no horizontal scroll | Accessibility reviewer |  | PASS / FAIL / HOLD |  |
| Media budgets and frame counts | Front-end reviewer |  | PASS / FAIL / HOLD |  |
| Final release | Project owner |  | PASS / FAIL / HOLD |  |

## 8. Open and UNVERIFIED items

- `aspen-wrap`, `aspen-frame` and `aspen-foundation` need approved stage references. They cannot pass until those references exist.
- Interior finish specifications are UNVERIFIED in `plan.json`.
- The exact office and gym window counts are not stated in the extracted drawing text. Read them from A104/A105 and record the count on the review.
- The deck-to-grade stair geometry is not established by A101. A102 and A105 show no projecting stair, so the checklist treats a projecting stair as a `FAIL`.
- Media budgets, frame counts and performance thresholds are targets or guesses from T04, not measurements of shipped assets.
- No generated image was checked and no browser test was run for this checklist. The result columns are intentionally blank.
