# E01 Aspen capture report

The set uses the existing Aspen model in a public build served on IPv4 loopback. I captured the live WebGL canvas at 2048 × 1152 in headless Chromium. I found no preset that combines neutral materials, a flat sky and soft shadows. The PNGs use Aspen’s standard cedar, graphite and light-oak finishes with the default Fair sky.

The elevation names follow the architect’s sheets. In app coordinates the A104 West street side faces −Z, the A104 North side faces +X, and the A102 East walk-out faces +Z. The A104 South side faces −X. The stills use the app’s perspective camera, with shot 04 offset downhill to show the grade change. The manifest records the rendered camera positions, aim points, vertical fields of view and flags.

## Commands run

- `git status --short`, `git diff --exit-code` and `git diff --cached --exit-code` checked the workspace and tracked files.
- `Get-Content` and `rg` read the brief, public build configuration, app route, Aspen model, navigation and existing capture helpers.
- `npm root -g`, `npm cache ls --offline --logs-max=0` and local module lookups located installed browser tooling. The script prefers Playwright when it resolves. This machine had cached Puppeteer Core and system Chrome, which handled the captures. The existing `live/node_modules` supplied the app dependencies.
- `node tools/model-home/capture-aspen.mjs` built and served the public app in memory and captured all 12 views.
- `node tools/model-home/capture-aspen.mjs 01 02 04 11` reran the four views affected by foreground plants or terrain.
- `node tools/model-home/capture-aspen.mjs 02 11` gave the North elevation and ADU more clearance at the frame edges.
- `node tools/model-home/capture-aspen.mjs 11` widened the ADU frame from the clearer camera position.
- `node --check tools/model-home/capture-aspen.mjs` checked script syntax. PowerShell and System.Drawing generated temporary review sheets and decoded the final PNGs. The manifest was checked against the PNG filenames and dimensions.

## Files created and shot checks

The deliverables are this report, [capture-aspen.mjs](../../../tools/model-home/capture-aspen.mjs), [clay-manifest.json](clay/clay-manifest.json) and the 12 PNGs below. A pass means the PNG has the requested dimensions and shows the requested subject clearly enough to use as a reference.

| Shot | Result | Drawing comparison |
| --- | --- | --- |
| [01 West elevation](clay/01-west-elevation.png) | Pass | A104 West. Street entry block, four garage bays and the stepped roofline. |
| [02 North elevation](clay/02-north-elevation.png) | Pass | A104 North and A105 upper perspective. Office and gym glazing, garage end and deck-side return. |
| [03 East elevation](clay/03-east-elevation.png) | Pass | A102 East and both A105 perspectives. The great-room slider and deck align between the upper wings, with three openings on each of the two lower suites. The far-right garage glazing is partially masked by the closer gym wing and landscaping. |
| [04 South/downhill elevation](clay/04-south-downhill-elevation.png) | Pass | A104 South and A105 lower perspective. The oblique view shows the South wing and lower massing. The ADU and planting screen some of the streetward return. |
| [05 Southeast aerial](clay/05-southeast-aerial.png) | Pass | Both A105 perspectives and A104. The central roof rises above the flanking wings. The offset ADU, lower suites, deck and roof planes read together. |
| [06 Deck wide](clay/06-deck-wide.png) | Pass | A101, A104 and A105. The deck sits between the wings, with the slider behind it and dining, loungers and spa in their plan zones. |
| [07 Entry/foyer](clay/07-entry-foyer.png) | Pass | A101. The foyer opens into the great room with the laundry and powder-room partitions to either side. |
| [08 Great room and kitchen toward the deck slider](clay/08-great-room-kitchen.png) | Pass | A101. The shared room, side kitchen and central deck opening match the plan arrangement. |
| [09 Kitchen island close](clay/09-kitchen-island.png) | Pass | A101. The island runs across the kitchen zone with four seats on its great-room side. |
| [10 Lower suite bedroom](clay/10-lower-suite-bedroom.png) | Pass | A102 Bedroom #6. The bed faces into the room with the stair along the adjacent wall. A101 establishes the stair above at the side of the deck. |
| [11 ADU exterior](clay/11-adu-exterior.png) | Pass | A101, A104 West and Southwest, and A105. The pavilion turns 20° relative to the main house in the app model. |
| [12 Lower terrace under the deck](clay/12-lower-terrace.png) | Pass | A102, A104 North and A105. The low covered bay, deck support and suite returns frame the terrace below the A101 deck. |

## Mismatches and limits

- **Garage and lower roof heights.** The garage roof top is 3.86 m above the main floor in the modeled section, about 4 in below the +13 ft callout on A102 and A104. The modeled lower roof tops sit at −0.10 m, about 4 in above the −8 in callout. The main roof steps are close to the +15 ft 7 in and +14 ft 3 in callouts.
- **Garage doors.** Shot 01 shows a glazed strip across the top of each of the four doors. A104 West depicts them as solid panels.
- **East glazing.** Shot 03 shows a band of cedar between the great-room slider and its transom. A102 depicts those panes in a continuous glazed assembly. A102 depicts each suite face with three similarly sized openings above a continuous base. The app uses a floor-height slider in the middle of each group.
- **North lower return.** A104 North and the upper A105 perspective show a narrow glazed opening in the exposed lower return. The corresponding outer wall of the app’s Bedroom #6 suite has no opening.
- **ADU side window.** A104 Southwest shows a short two-pane window. The corresponding long side of the 20° pavilion has a tall transomed window in the app.
- **Deck extent and stair.** The deck platform polygon is approximately 12.12 × 9.43 m, or 1,230 sq ft, compared with the 1,181 sq ft marked on A101. Those figures use the model polygon perimeter and the architect’s stated area respectively. The app also shows a full stair flight projecting about 4.28 m from the deck edge down to the lawn. That flight is absent from the A102 elevation and both A105 perspectives. The A101 deck outline alone does not establish its geometry.
- **Staging.** The live great room uses a straight sofa and a different chair grouping from the sectional symbol on A101. The exterior views also show the app’s planting, paving, roof services and surrounding terrain, which are simplified or omitted on the reference sheets.

The source sheets are raster images. I compared visible opening patterns and massing, and used the model and labeled dimensions where available. I could not verify concealed openings or exact construction dimensions from the stills. I used A102 for Bedroom #6 and the lower terrace because A101 only shows the main floor and deck.

The app and tracked files were left untouched. No dependencies were installed, no commits or pushes were made, and the capture server and browser requests were confined to localhost.
