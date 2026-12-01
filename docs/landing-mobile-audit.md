# Cuby Studio mobile landing audit

The baseline is `ebd6751`, the `ui-revert-1` merge. Both builds were opened in Playwright Chromium with touch input, device scale 2, the low 3D tier and the repository’s sandboxed iframe and artifact CSP. The viewport matrix used 4× CPU throttling. Photo times are milliseconds from frame navigation to decode plus two animation frames, a proxy for when the photo can be seen.

## First screen

| CSS viewport | Before | After | First photo before → after | Explore after |
| --- | --- | --- | ---: | ---: |
| 360 × 640 | [Screenshot](/tmp/cuby-shots/landing-mobile-1/before-360x640.png) | [Screenshot](/tmp/cuby-shots/landing-mobile-1/after-360x640.png) | 1,512 → 818 ms | 324 × 56 px |
| 390 × 844 | [Screenshot](/tmp/cuby-shots/landing-mobile-1/before-390x844.png) | [Screenshot](/tmp/cuby-shots/landing-mobile-1/after-390x844.png) | 1,000 → 872 ms | 351 × 56 px |
| 412 × 915 | [Screenshot](/tmp/cuby-shots/landing-mobile-1/before-412x915.png) | [Screenshot](/tmp/cuby-shots/landing-mobile-1/after-412x915.png) | 1,358 → 761 ms | 371 × 56 px |
| 430 × 932 | [Screenshot](/tmp/cuby-shots/landing-mobile-1/before-430x932.png) | [Screenshot](/tmp/cuby-shots/landing-mobile-1/after-430x932.png) | 2,109 → 1,117 ms | 387 × 56 px |
| 844 × 390 | [Screenshot](/tmp/cuby-shots/landing-mobile-1/before-844x390.png) | [Screenshot](/tmp/cuby-shots/landing-mobile-1/after-844x390.png) | 1,354 → 951 ms | 213 × 56 px |

The baseline fit each viewport. It showed an inset, drifting image, a “CUBY” wordmark, a 44 px home heading on phones, a 14 px description and a 12 px Explore label. The visible Explore affordance was 104 × 36 px and sat 56 px above the screen edge in portrait. A transparent button covered the frame and opened 3D on a tap anywhere in the photo. Swipe worked and wrapped around the collection, with instructions available to assistive technology. The visible page gave no browsing cue, home position or direct selection control. Explore gave no visible indication of the 3D destination.

The new screen uses the full frame for the photo. “Cuby Studio” is the first heading, followed by “Design your Cuby home in 3D,” the existing studio site title copy. The current home and an active dot identify the selection. Each named dot is a 44 × 44 px button. The arrow keys browse in both directions, the home heading announces changes, and the Explore button names the selected home and its 3D destination for assistive technology. In portrait the bottom button is full width, with a 16 px base gap plus any gesture inset. Landscape places the button at bottom right. A tap on the image leaves the landing open.

The baseline’s darker bottom scrim kept the home name readable in the reviewed frames, though the Explore label was small. The new static scrim is dark behind both text groups and leaves the centre of the photo open. Across all six homes, the minimum calculated white-text contrast against the brightest background pixel within the sampled text bounds was 11.1:1 at 412 × 915 and 7.2:1 at 844 × 390. Startup layout shift stayed below 0.002 in both builds, with the photo slot and controls sized before image decode.

## Photo crop review

The original landscape renders naturally show a slice of the façade on tall viewports. The in-app hero uses the existing first render for each home and an individual horizontal `object-position`. Landscape shows more of the building around the same focal point. [Before crops](/tmp/cuby-shots/landing-mobile-1/before-homes.jpg) · [After crops](/tmp/cuby-shots/landing-mobile-1/after-homes.jpg)

| Home | Before at 412 × 915 | After focal point |
| --- | --- | --- |
| Canyon Modern | Centre cladding and patio stayed visible through the drift. | 51% keeps the glazing, cedar and patio in the same frame. |
| Aspen | The crop favoured the far end of the stair. | 54% centres the balcony and keeps more of the approach. |
| Modern Farmhouse | The entry sat near the right of the crop. | 56% centres the main gable and orange door. |
| LA Rebuild (private) | Front window and door were centred, with a large lawn foreground. | 56% keeps the front entry visible; the bottom scrim covers part of the foreground. |
| Palisades 694 | The crop favoured the stone wall and glazing. | 49% holds the stone and shows more of the porch edge. |
| Palisades 1118 | The crop favoured the stone wall and planting. | 56% puts the sheltered entry and terrace nearer the centre. |

## Frame and handoff

- A 48 px simulated artifact header left a 412 × 867 iframe. Both builds fit the frame with zero horizontal overflow. The new CTA ends 16 px above its lower edge. [Before header](/tmp/cuby-shots/landing-mobile-1/before-header.png) · [After header](/tmp/cuby-shots/landing-mobile-1/after-header.png)
- With a 44 px top safe area and 34 px bottom safe area emulated, Chrome computed 82 px of top padding and 50 px of bottom padding. The packaged page now includes viewport-fit metadata and opened at 412 CSS px in the mobile browser. [Safe-area screenshot](/tmp/cuby-shots/landing-mobile-1/after-safe-area.png)
- Plain `?home=aspen` selects Aspen on the landing. `?start=new` opens the new-build route. Artifact and website view-only shares bypass the landing and retain the disabled Design button. A same-origin website host received the existing embed progress and ready messages and used reveal and hide successfully.
- Explore retains the existing scene-opening progress and holds the selected photo until the 3D frame is drawn. The handoff uses a short opacity fade, with immediate swaps under reduced motion. The 3D scene, grey viewer chrome and colour wheel retain their existing behavior.
- In one paired 412 × 915 cold-open run with 4× CPU throttling and SwiftShader, the first 3D draw came 10.2 s after tapping Explore before the change and 11.1 s after it. The landing cleared at 13.4 s and 15.0 s respectively. Both first frames drew 66 calls and 87,505 triangles. On the new build, an immediate tap also has to load the deferred engine module. [Before scene](/tmp/cuby-shots/landing-mobile-1/before-scene.png) · [After scene](/tmp/cuby-shots/landing-mobile-1/after-scene.png)

## Cost and gesture pacing

- The Canyon Modern photo fell from 163,134 bytes for a 1440 × 1620 two-frame strip to 50,972 bytes for a single 1280 × 720 WebP. Before interaction, the only other landing image is the next home, Aspen at 52,238 bytes. The measured cold resource bodies around first paint went from 4.21 MB to 2.74 MB uncompressed. The main JS file went from 1.07 MB to 550 kB gzipped.
- The 3D engine starts after the existing photo-decode and idle handshake. A held gesture delays engine initialization. Explore promotes scene work immediately. The sunlight study worker loads on demand when a study runs.
- Six scripted bidirectional swipes at 390 × 844 with 4× CPU throttling measured 16.7 ms median and 16.8 ms p95 between animation frames in both builds, averaging about 59 fps. The ready photo reached 98% opacity in 188–205 ms after release, compared with 733–827 ms on the baseline. The hero follows the drag, a short flick can advance by projected travel, and the image snaps back to centre. The existing 3D engine warmed after the idle window while the landing remained visible.
- These are Chromium and SwiftShader measurements. The real Claude header, Samsung/iPhone frame pacing and physical device 3D load times still need device verification.

## Verification

- `npx tsc -b` passed.
- `npx vitest run` passed with 387 tests across 64 files and 3 tests skipped. The landing scheduler, share routes, embed protocol, brochure and sun suite passed a focused rerun.
- Private and `CUBY_PUBLIC=1` Vite builds passed. The private artifact payload contains 481 files against the 512-file budget. The public payload contains 460 files and excludes the LA Rebuild hero, model assets and landing copy.
- The artifact scanner passed for both builds. A local package smoke test opened the landing and entered 3D with zero external requests.
- The landing-only journey passed at [360 × 640](/tmp/cuby-shots/landing-mobile-1/journey-360x640/journey.json) and [390 × 844](/tmp/cuby-shots/landing-mobile-1/journey-390x844/journey.json). It checks the tap sizes, a full touch loop including wraparound, a reverse swipe, direct dot selection immediately after swiping and keyboard navigation. The viewport [comparison sheet](/tmp/cuby-shots/landing-mobile-1/comparison.jpg) shows the five before/after pairs.
- The five-home public journey also passed at 390 × 844 with reduced motion. [Journey report](/tmp/cuby-shots/landing-mobile-1/journey-public-reduced/journey.json)

```sh
xvfb-run -a node tools/qa-journey.cjs --dist /tmp/cuby-dist/landing-mobile-1-after \
  --out /tmp/cuby-shots/landing-mobile-1/journey-360x640 --phase landing --phone --viewport 360x640
xvfb-run -a node tools/qa-journey.cjs --dist /tmp/cuby-dist/landing-mobile-1-after \
  --out /tmp/cuby-shots/landing-mobile-1/journey-390x844 --phase landing --phone --viewport 390x844
```
