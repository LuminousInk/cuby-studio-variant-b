# Aspen model tour

Rendered the existing Aspen model in headless Edge on localhost using the default finishes and Fair sky. The capture build omitted island countertop props and thinned trees around the same 270- and 315-degree stations as the orbit stills. For the flythrough, one panel of the great-room slider was staged open in memory.

| Output | Contents |
| --- | --- |
| Orbit WebPs | orbit-0001 through orbit-0144. 144 frames from the deck at 180 degrees through 270, 0 and 90, back to 180. |
| Flythrough WebPs | fly-0001 through fly-0120. 120 frames from the deck side through the slider, with kitchen and living room holds. |
| [Orbit MP4](clay/tour/tour-orbit.mp4) | 1280 x 720 H.264, 24 fps, 6 s, no audio. |
| [Flythrough MP4](clay/tour/tour-fly.mp4) | 1280 x 720 H.264, 24 fps, 5 s, no audio. |
| [Manifest](clay/tour/tour-manifest.json) | Per-frame position, aim, vertical FOV and film progress. Orbit p 0.03-0.66, deck hold p 0.66-0.76 on orbit-0144, flythrough p 0.76-1.00. |
| [Contact sheet](clay/tour/tour-contact.png) | Every 12th frame. Orbit in the top three rows and flythrough in the bottom three rows. |

Both WebP sequences are 1280 x 720 with Chromium's encoder quality set to 0.80. The orbit uses the still manifest's 33.5 m radius, 61.5-degree vertical FOV and fixed aim, at 25 ft above the A102/A104 grade datum. The angular speed eases in and out.

## Visual review

The sea appeared in the middle of the orbit and was absent in the deck-side start and finish. I inspected the contact sheet and the closest rendered frames to the requested bearings.

| Requested bearing | Closest frame and bearing | Sea |
| --- | --- | --- |
| 180 | orbit-0001 and 0144, both 180.0 | No. Inland view from the deck side. |
| 225 | orbit-0027, 223.6 | No. |
| 270 | orbit-0042, 268.6 | Yes, to the right beyond the bluff. |
| 0 | orbit-0072, 358.5 | Yes, beyond the street-side roofline. |
| 90 | orbit-0103, 91.4 | Yes, to the left. |
| 135 | orbit-0118, 136.4 | No. |

A foreground trunk and branches partially obscure the garage and roof around orbit-0091 to orbit-0103. I saw no wall clipping in the reviewed flythrough frames. The camera enters at fly-0049 and reaches the balcony-door pose at fly-0051. Interior exposure steps brighter at fly-0049. Kitchen frames 0069-0083 hold on the island and four stools. Living room frames 0106-0120 hold with the seating to the left and slider to the right, where dining pendants overlap the glass.

## Checks and limits

Ran node --check and the full capture script. A Node check read all 264 WebP headers and verified frame numbering, pose geometry, hold poses and film progress. FFprobe decoded both clips and confirmed their dimensions, frame counts, duration, frame rate and lack of audio. The contact sheet was opened and reviewed.

The captured model has no solar panels or construction stages. Those are for later generation. Full collision certification and drawing conformity are UNVERIFIED.
