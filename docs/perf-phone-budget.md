# Phone render budget

The baseline is `da16bd2`, the contact-shadow merge. The local production-build probe uses Chromium with software WebGL in the artifact’s sandboxed iframe. Phone samples use a 390 × 844 viewport at DPR 1. The probe waits for scene streaming and the occupied room’s reflection capture and blend before measuring. Draws and triangles include every pass of one submitted frame. JS heap is Chromium’s reading before forced collection and excludes GPU allocations.

The exterior ceilings are 250 draws and 600,000 triangles. The room ceiling is 150 draws. The room is the authored great-room station, or the first walk station when the home has no station named `great`.

### Implementation

- The phone camera rejects furniture batches and individual instances fully behind built opaque wall and floor surfaces. The wall panels leave the full openings clear and the floors use their actual triangles, including stair cutouts. Indoor views apply the same test to landscape batches. Room probes and shadow refreshes retain the full caster set.
- Four dense, shared furniture scans have alternate index buffers generated offline. The phone exterior camera selects them when their projected geometric error is subpixel. Close-up furniture, room views and the original shadow geometry use the source mesh. Medium phone lawn and planting use per-instance frustum culling. Distant lawn blades use simpler indices on the same vertices, and distant quiver trees use the existing lower-detail geometry.
- Thin transmitting furniture samples a mipmapped copy of the opaque framebuffer on phones. This retains Three’s transmission shader and avoids resubmitting the opaque scene for a curtain or thin glass surface. Desktop and high-tier renders use the existing path.
- A home switch releases the old scene’s GPU resources and decoded asset caches. Back navigation can reuse the browser’s cache of packaged files. The switch probe compares each home with itself on the next lap and can enforce the 10% ceiling on retained JS heap and resident textures.

### Measurements

The entries show before → after. A dash marks an unmeasured sample. The table uses the latest available measurements. Some screenshot pairs are from intermediate builds and retain their separate frame reports in `after-390/`.

| Home | Tier | View | Draws | Triangles | Textures | Geometries | Programs | JS heap (MiB) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Canyon Modern | low | hero | 197 → 182 | 403,988 → 390,623 | 326 → 326 | 212 → 212 | 105 → 103 | 142.6 → 141.7 |
| Canyon Modern | low | room | 121 → 106 | 195,542 → 167,144 | 329 → 329 | 214 → 214 | 203 → 200 | 98.7 → 102.8 |
| Canyon Modern | medium | hero | 267 → 232 | 753,490 → 605,059 | 439 → 430 | 278 → 261 | 125 → 121 | 137.4 → 149.7 |
| Canyon Modern | medium | room | 168 → 138 | 295,891 → 220,979 | 447 → 438 | 280 → 263 | 232 → 226 | 113.4 → 149.7 |
| Aspen | low | hero | 208 → 202 | 730,672 → 516,802 | 316 → 316 | 237 → 243 | 102 → 100 | 129.2 → 170.8 |
| Aspen | low | room | 140 → 132 | 451,614 → 412,282 | 319 → 319 | 238 → 244 | 144 → 142 | 112.0 → 111.8 |
| Aspen | medium | hero | 371 → 262 | 1,228,757 → 833,602 | 477 → 404 | 375 → 281 | 123 → 120 | 209.6 → 179.3 |
| Aspen | medium | room | 269 → 149 | 586,452 → 408,762 | 485 → 412 | 376 → 282 | 227 → 222 | 139.9 → 179.3 |
| Modern Farmhouse | low | hero | 162 → 156 | 412,054 → 392,002 | 253 → 253 | 176 → 176 | 90 → 88 | 113.7 → 110.8 |
| Modern Farmhouse | low | room | 83 → 82 | 136,809 → 131,815 | 253 → 253 | 176 → 176 | 90 → 88 | 82.3 → 82.0 |
| Modern Farmhouse | medium | hero | 228 → 206 | 758,453 → 586,529 | 338 → 328 | 227 → 213 | 112 → 110 | 151.6 → 132.6 |
| Modern Farmhouse | medium | room | 129 → 115 | 269,417 → 206,964 | 341 → 331 | 227 → 213 | 115 → 113 | 111.7 → 132.6 |
| Palisades 694 | low | hero | 158 → 150 | 282,228 → 254,297 | 251 → 251 | 168 → 169 | 91 → 89 | 109.9 → 100.0 |
| Palisades 694 | low | room | 77 → 75 | 143,226 → 135,106 | 254 → 254 | 169 → 170 | 126 → 124 | 80.0 → 80.8 |
| Palisades 694 | medium | hero | 224 → 204 | 601,127 → 444,214 | 340 → 332 | 223 → 208 | 116 → 110 | 118.9 → 132.6 |
| Palisades 694 | medium | room | 115 → 109 | 320,360 → 236,661 | 348 → 340 | 224 → 209 | 204 → 196 | 98.5 → 132.6 |
| Palisades 1118 | low | hero | 168 → 150 | 355,551 → 281,425 | 281 → 281 | 185 → 186 | 97 → 96 | 117.3 → 146.2 |
| Palisades 1118 | low | room | 87 → 81 | 156,435 → 144,050 | 284 → 284 | 186 → 187 | 135 → 134 | 117.3 → 88.1 |
| Palisades 1118 | medium | hero | 239 → 202 | 673,829 → 482,640 | 382 → 375 | 246 → 230 | 119 → 113 | 117.3 → 132.6 |
| Palisades 1118 | medium | room | 130 → 114 | 313,440 → 237,200 | 390 → 383 | 247 → 231 | 209 → 200 | 117.3 → 132.6 |
| LA Rebuild (private) | low | hero | 352 → 144 | 670,661 → 288,755 | 262 → 262 | 185 → 185 | 110 → 107 | 129.9 → 138.9 |
| LA Rebuild (private) | low | room | 199 → 101 | 336,813 → 163,361 | 284 → 284 | 186 → 186 | 225 → 220 | 97.9 → 83.5 |
| LA Rebuild (private) | medium | hero | 450 → 186 | 894,508 → 407,812 | 337 → 329 | 228 → 211 | 131 → 124 | 114.1 → 147.8 |
| LA Rebuild (private) | medium | room | 243 → 131 | 472,635 → 244,631 | 350 → 342 | 228 → 211 | 190 → 236 | 129.0 → 89.3 |

### Measured misses

- Canyon Modern, medium, hero measured 232 draws and 605,059 triangles. The largest contributors were 249,811 from furniture and 173,811 from vegetation (triangles).
- Aspen, medium, hero measured 262 draws and 833,602 triangles. The largest contributors were 401,489 from furniture and 278,073 from vegetation (triangles).

### Home switching

The probe follows in-app route changes in a single browser context. It requests garbage collection after each settled frame and compares each home with itself after one lap. The regression gate compares precise Chromium JS heap and resident textures against a 10% band.

| Switch | Home | Geometries | Textures | Retained JS heap (MiB) |
| ---: | --- | ---: | ---: | ---: |
| 0 | desert-694 | 169 | 251 | 25.25 |
| 1 | desert-1118 | 181 | 282 | 27.31 |
| 2 | desert-694 | 163 | 252 | 27.47 |
| 3 | desert-1118 | 181 | 283 | 28.46 |
| 4 | desert-694 | 163 | 253 | 28.45 |
| 5 | desert-1118 | 181 | 284 | 29.08 |
| 6 | desert-694 | 163 | 254 | 28.59 |
| 7 | desert-1118 | 181 | 285 | 29.23 |
| 8 | desert-694 | 163 | 255 | 29.23 |
| 9 | desert-1118 | 181 | 286 | 29.89 |
| 10 | desert-694 | 163 | 256 | 29.69 |

The largest same-home changes after warm-up were 9.4% in retained heap and 1.6% in textures after 10 switches. The ten-switch check met the 10% band. Both homes gained four resident textures over the measured laps.

A separate five-home run recorded seven switches. Canyon Modern returned at +5.8% heap and +0.9% textures. The repeated Aspen and Modern Farmhouse samples also stayed within 10%. The raw samples are in `memory-final/` and `memory-precise/`.

### Visual and build verification

Full images, 100% crops, renderer breakdowns, and the capture gaps are in `/tmp/cuby-shots/phone-budget-1/`. Before is on the left. The reviewed crops preserve the room layout, glazing and sun patches. The largest visible difference in those crops is fine grass and foliage variation in Canyon Modern’s low-tier exterior.

TypeScript and the public and private production builds passed. Vitest passed 387 tests with 3 skipped. The interior audit found zero errors across 20 packages. Existing goldens have no changes. The public build contains 451 files and the artifact inventory check found zero LA Rebuild assets or listing names.

The full desktop comparison remains incomplete. Chromium crashed on a baseline desktop capture and during a switch run. The headless phone journey passed all five home switches and browser back and forward. The journey failed the Walk in wrapping assertion and timed out opening the landscape time panel.
