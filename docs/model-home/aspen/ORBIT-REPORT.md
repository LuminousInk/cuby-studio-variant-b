# Aspen orbit and interior captures

The set contains 13 PNGs at 2048 x 1152, rendered from the existing Aspen scene in headless Chromium on loopback. The capture build uses Aspen's default finishes and Fair sky. It omits island countertop props and thins trees within 16 m of the south and southwest orbit stations consistently across the set.

The orbit holds a 33.5 m horizontal radius, a 61.5-degree vertical FOV and a camera height 25 ft above the A102/A104 grade datum (-1 ft relative to the main floor). Clearance from the sloping app terrain varies by station. The lot camera is 25 ft above the terrain directly below it. Azimuth 0 faces the street entrance from -Z, 90 is +X, 180 is +Z and 270 is -X. Actual camera poses are in the [manifest](clay/orbit/orbit-manifest.json).

| PNG | Composition | Sea or coast |
| --- | --- | --- |
| [orbit-az000](clay/orbit/orbit-az000.png) | West street elevation, front entrance, garage and ADU. | Distant sea beyond the roofline. |
| [orbit-az045](clay/orbit/orbit-az045.png) | Northwest approach across the garage court toward the entrance. | Sea on the left. |
| [orbit-az090](clay/orbit/orbit-az090.png) | North side, garage end, office and gym wing. | Sea and bluff edge on the left. |
| [orbit-az135](clay/orbit/orbit-az135.png) | Northeast view of the deck, gym wing and walk-out. | No. The camera faces inland. |
| [orbit-az180](clay/orbit/orbit-az180.png) | East walk-out, centered on the slider, deck and lower suites. | No. The camera faces inland. |
| [orbit-az225](clay/orbit/orbit-az225.png) | Southeast view of the deck, lower suites and ADU. | No. The camera faces inland. |
| [orbit-az270](clay/orbit/orbit-az270.png) | South side with the ADU in front of the main wing. | Sea and bluff edge on the right. |
| [orbit-az315](clay/orbit/orbit-az315.png) | Southwest view from the ADU side toward the street entrance. | Sea beyond the ADU on the right. |
| [int-balcony-door](clay/orbit/int-balcony-door.png) | Standing just inside the upper deck slider, looking back across the great room. | No. The camera faces into the room. |
| [int-kitchen-hero](clay/orbit/int-kitchen-hero.png) | Flythrough landing on the island, four stools and back cabinet run. | No. The glazing is out of frame. |
| [int-living-hero](clay/orbit/int-living-hero.png) | Seating and fireplace on the left, with the slider across the right third. Dining pendants overlap part of the glazing. | A narrow sea glimpse through the right pane. |
| [int-kitchen-island-laptop-position](clay/orbit/int-kitchen-island-laptop-position.png) | Seated eye height of 1.18 m, with a clear island surface for the laptop. | Distant sea through the deck glazing. |
| [lot-wide-25ft](clay/orbit/lot-wide-25ft.png) | Uphill context showing the house outline, building pad and driveway for the cleared-lot and pile stages. | Sea and portions of the coast beyond the house. |

## Drawing comparison

- **A101 / interiors.** The island and four stool positions, shared great room and deck opening read as drawn. The app stages a straight sofa with loose chairs. A101 shows a sectional.
- **A102 / east walk-out.** The app has a solid strip between the wide deck slider and its transom. A102 depicts one continuous glazed assembly. The center opening in each app lower-suite group is a floor-height slider. A102 shows a continuous base below the groups.
- **A103 / roof.** The flat app roofs show membrane and garage gravel finishes. A103 specifies insulated metal roof panels. The model includes visible roof services and slopes the ADU roof, where A103 indicates 0:12.
- **A104 / elevations.** The four garage doors have glazed top strips. A104 West depicts solid panels. The app's garage roof top is 3.86 m above the main floor, about 4 in below the +13 ft callout. The narrow lower opening on A104 North is absent in the corresponding app wall. The app ADU side window is taller than the short two-pane window on A104 Southwest.
- **A102 and A105 / deck.** The app adds a lawn stair projecting beyond the deck edge. That flight is absent from the east elevation and both A105 perspectives.

## Checks and limits

Ran `node --check tools/model-home/capture-orbit.mjs` and `node tools/model-home/capture-orbit.mjs`. PowerShell and System.Drawing decoded all 13 PNGs and matched the dimensions and filenames to the manifest. A numeric check confirmed the orbit bearings, common radius, height, aim and FOV, the lot's terrain clearance and the laptop camera's seated height. The raster sheets and the final frames were compared visually. Tracked worktree and index diffs were empty.

The sea requirement remains unmet at 135, 180 and 225 degrees because the fixed coastal scene puts the water behind those inward-facing cameras. Exact dimensional conformity, concealed construction and code compliance are UNVERIFIED.

The command policy blocked cleanup of the hidden review folder in `clay/orbit/`. The manifest lists the final set in the parent directory.
