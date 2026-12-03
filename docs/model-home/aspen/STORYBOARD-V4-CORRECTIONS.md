# STORYBOARD V4 corrections (owner, 2026-12-02; these override STORYBOARD-V3 where they conflict)

## Camera and ocean logic
- The **finished home is shown from the balcony (deck) side, not the front.** The 360 orbit starts and ends on the balcony side; the finished state and the 6-second style cycle both live on that balcony-side view (camera about 25 ft up, looking at the deck, the great-room slider and the lower suites).
- **The ocean is NOT a feature of the finished views.** It is visible **only during the build orbit**, at the point halfway through the 360 where the camera is on the uphill/street side looking seaward past the half-assembled steel frame. The finished balcony-side views have the Pacific behind the camera, so keep the background to the lot, planting, bluff edge and sky, not a big ocean horizon.
- Interior: the living-room shot keeps the ocean through the wide slider (owner's original request), since that is a view out of the house.
- Orbit azimuth map (to be confirmed against `clay/orbit/orbit-manifest.json` once Q17 lands): azimuth 0 = balcony side; about 180 = uphill/street side looking seaward (ocean visible here, at the frame stage); 360 = back to the balcony side, where the frame resolves to the finished home.

## Image direction (the first generated test was "nice enough but boring")
- Do **not** repeat the front-elevation, eye-level, flat golden-hour composition.
- Finished balcony-side hero: low-angle drama at about 25 ft: the long deck cantilevering over the slope in the foreground, the cedar-clad great-room volume and glass above it, lower suites tucked below, deep layered roof planes, warm glowing interior at blue hour, strong raking light, depth from planting and stone retaining walls. No ocean horizon.
- Lighting should vary by style (see STYLE-DIRECTION-V2.md) so the cycle feels like three different moods, not three paint jobs.

## Rejected assets
`generated/T02-ext-coast-test.png` (pastel beige, flat) and `generated/T03-ext-mcm-test.png` (brown, dated) are rejected by the owner ("ugly"). `generated/T01-ext-farm-test.png` is "nice enough but boring": kept only as a fidelity proof, to be replaced.

## Spend rule (owner)
**Do not generate if it uses credits.** The Higgsfield connector currently bills credits (trial unlimited reports as inactive in this session). No generation from the Claude Code session until the owner says the trial allowance is active for this connector or explicitly approves credit spend.
