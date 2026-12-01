# Studio stills and walkthrough QA

Blender 5.3.0 build `02f0899d78e3` rendered the stills and walkthroughs on CPU. The still recipe separates sky color from diffuse lighting, uses multiple-scattering Nishita, and gives the bounded cumulus volume sharper density detail. Two forward-scattering haze layers catch light at different heights. The camera-only sun disk uses a soft shoulder and the compositor applies a restrained Fog Glow. The render retains level camera verticals, shallow depth of field, AgX, vignetting, grain, and linked garden meshes.

The review covers five heroes, five matching cladding alternates, five matching dusk views, and the backlit Canyon Modern approach. The Variant A references use separate cameras, terrain, and in some cases different geometry. The sky audit uses the render depth pass and a camera-matched, cloud-free control. The CSV includes sky coverage, saturation, blue dominance, luma gradient, luma variation, estimated cloud coverage and timing for every reviewed frame. [Sky and timing CSV](/tmp/borg-render-recipes-1/qa/sky-and-timing.csv)

| Home | Studio-renders-2 and candidate | Variant A reference | Six walkthrough frames |
| --- | --- | --- | --- |
| Canyon Modern | [Stills](/tmp/borg-render-recipes-1/qa/woodland-modern-comparison.jpg) | [Reference](/tmp/borg-render-recipes-1/qa/woodland-modern-variant-a.jpg) | [Walkthrough](/tmp/borg-render-recipes-1/qa/woodland-modern-video.jpg) |
| Modern Farmhouse | [Stills](/tmp/borg-render-recipes-1/qa/modern-farmhouse-comparison.jpg) | [Reference](/tmp/borg-render-recipes-1/qa/modern-farmhouse-variant-a.jpg) | [Walkthrough](/tmp/borg-render-recipes-1/qa/modern-farmhouse-video.jpg) |
| Aspen | [Stills](/tmp/borg-render-recipes-1/qa/aspen-comparison.jpg) | [Reference](/tmp/borg-render-recipes-1/qa/aspen-variant-a.jpg) | [Walkthrough](/tmp/borg-render-recipes-1/qa/aspen-video.jpg) |
| Palisades 694 | [Stills](/tmp/borg-render-recipes-1/qa/desert-694-comparison.jpg) | [Reference](/tmp/borg-render-recipes-1/qa/desert-694-variant-a.jpg) | [Walkthrough](/tmp/borg-render-recipes-1/qa/desert-694-video.jpg) |
| Palisades 1118 | [Stills](/tmp/borg-render-recipes-1/qa/desert-1118-comparison.jpg) | [Reference](/tmp/borg-render-recipes-1/qa/desert-1118-variant-a.jpg) | [Walkthrough](/tmp/borg-render-recipes-1/qa/desert-1118-video.jpg) |

The new golden-hour stills and cladding matches were selected for all five homes. The new Modern Farmhouse and Palisades 694 dusk renders give the porch and small cloud edges better separation. Canyon Modern, Aspen and Palisades 1118 retain the studio-renders-2 dusk for their cleaner twilight gradients. The quieter planting near the houses and the simplified hills remain visible, especially against the Variant A references.

The backlit Canyon Modern approach keeps the prior frame. The stronger haze trial caught the sun above the roofline but introduced speckle across the shaded cladding at ten samples. The lower-haze recipe retained the sky color with a harder horizon gradient. [Backlit haze comparison](/tmp/borg-render-recipes-1/qa/canyon-daylight.jpg)

Across the 16 matched comparisons, median estimated cloud coverage rose from 28.1% to 40.6%, and median display-space blue dominance moved from 0.191 to 0.198. Haze and glare also contribute to the coverage estimate. The candidate stills took 9–24 seconds to set up and 58–193 seconds to render and encode on the shared host. The 1280 × 720 source frames used an eight-sample ceiling. The delivery includes the existing 720, 1200 and 2400 px WebP sizes and five refreshed configurator landing strips.

The walkthroughs sample the settled app’s collision-checked tour. Each eight-second clip uses 48 source frames at 640 × 360 with 3-sample Cycles and CPU OIDN. FFmpeg interpolates slow motion within each shot to 24 fps and holds the source frames across fast turns. Each public home has a silent H.264 faststart MP4, a VP9 WebM, and a WebP poster. The QA decodes every frame in both formats and extracts six for visual inspection.

| Home | H.264 MP4 bytes | VP9 WebM bytes | Logged wall time | CPU budget charged |
| --- | ---: | ---: | ---: | ---: |
| Canyon Modern | 811,373 | 747,080 | 14.2 min | 40.0 min |
| Modern Farmhouse | 590,415 | 523,244 | 7.1 min | 13.0 min |
| Aspen | 779,427 | 701,385 | 8.6 min | 16.2 min |
| Palisades 694 | 1,072,513 | 1,027,271 | 7.1 min | 13.8 min |
| Palisades 1118 | 852,799 | 724,715 | 5.3 min | 10.1 min |

Time is accumulated across recorded CLI stages, including alternate encodes. The budget charges all allotted CPU cores for elapsed time with a three-core maximum and niceness 10. Modern Farmhouse resumed from 12 validated frames after the host stopped an initial attempt. The subsequent encodes of all five homes reused 48 validated PNGs each. [FFprobe and stage timing data](/tmp/borg-render-recipes-1/qa/video-checks.json)

The low-tier phone smoke on Canyon Modern measured 38 scene draw calls and 65,068 scene triangles in both the baseline and delivery. The full frame measured 41 calls and 65,071 triangles in both captures. Software GL sampled 0.6 and 1.0 fps, respectively, on the shared host. [Framed phone capture](/tmp/borg-render-recipes-1/qa/live-phone.png)

## Build and browser checks

TypeScript passed. Vitest passed 314 tests with three existing skips. The golden files matched. The production and public Vite builds passed with 299 and 279 files, respectively. The full artifact saves one file by including the small export menu in the app entry. Export generation still loads on demand.

The assembled Studio site passed `tools/site/studio-test.cjs` on desktop and iPhone 13. A separate browser check confirmed muted looping playback and pause controls, the correct media source on each of the five home pages, and zero video requests for iPhone, reduced motion, and data saver. All validation ran locally. [Desktop and phone preview](/tmp/borg-render-recipes-1/qa/studio-desktop-phone.jpg) · [Studio smoke log](/tmp/borg-render-recipes-1/final-site-test.log) · [Video browser check](/tmp/borg-render-recipes-1/final-media-check.log)
