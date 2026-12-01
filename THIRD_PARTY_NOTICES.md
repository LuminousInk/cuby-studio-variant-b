# Third-party notices

## Text plans and design tools

| Project | Revision | License | Use in Cuby Studio |
| --- | --- | --- | --- |
| [ArchLang](https://github.com/ChanMeng666/archlang) | `1756dc3` | [MIT](https://github.com/ChanMeng666/archlang/blob/1756dc3/LICENSE) | `live/src/model/arch.ts`, `live/src/model/archExamples.ts`. Independent implementation of a compatible plan syntax subset and selected validation rules. The examples were authored for Cuby. |
| [3D New Era AI](https://github.com/leandrodaf/3d-new-era-ai) | `a25cd6d` | [MIT](https://github.com/leandrodaf/3d-new-era-ai/blob/a25cd6d/LICENSE-MIT) OR [Apache-2.0](https://github.com/leandrodaf/3d-new-era-ai/blob/a25cd6d/LICENSE-APACHE) | `tools/cuby-mcp/`. Reference for the local design tool surface, typed arguments, and actionable placement feedback. Independent Node implementation. |
| [Roomsmith](https://github.com/Rumeasiyan/roomsmith) | `0e1c042` | [MIT](https://github.com/Rumeasiyan/roomsmith/blob/0e1c042/LICENSE) | `live/src/layout/furnish.ts`, `tools/cuby-mcp/design.mjs`. Workflow reference for reporting room measurements, proposed placements, and design reasoning. |

**[Pascal Editor](https://github.com/pascalorg/editor/tree/d1a23f1)** · `d1a23f1` · [MIT](https://github.com/pascalorg/editor/blob/d1a23f1/LICENSE), Copyright (c) 2026 Pascal Group Inc. Workflow and geometry references. Cuby's implementation uses HomeSpec and its own canvas and history.

- Pascal `packages/editor/src/components/tools/wall/wall-typed-entry.ts`, `packages/editor/src/lib/snapping-mode.ts` and `packages/editor/src/lib/measurement-parser.ts` informed snap-mode controls and exact wall length entry in `live/src/editor/planGeometry.ts`, `PlanCanvas.tsx` and `units.ts`.
- Pascal `packages/core/src/lib/space-detection.ts` and `packages/editor/src/components/tools/zone/zone-tool.tsx` informed regeneration of wall-bounded rooms in `live/src/editor/roomDetection.ts`.
- Pascal `packages/editor/src/components/editor-2d/floorplan-measurement-tool-layer.tsx` informed draft and pinned measurement interaction in `live/src/editor/PlanCanvas.tsx` and `planDrawing.ts`.
- Pascal `packages/editor/src/components/ui/floating-level-selector.tsx`, `packages/core/src/agent-operations/duplicate-level.ts` and `packages/editor/src/components/systems/roof/roof-edit-system.tsx` informed level management and on-plan roof editing in `live/src/editor/EditorPanel.tsx` and `drafting.ts`.

## Architectural export

- **ArchLang**, MIT, reference commit `1756dc3`. `live/src/export/plan.ts`, `drawings.ts`, `dxf.ts` and `geometry.ts` use its conventions for shared drawing primitives, wall poché, dimension ticks, unit declarations and input validation. The implementation is specific to Cuby HomeSpec. [ArchLang source and license](https://github.com/ChanMeng666/archlang/tree/1756dc3)
- **Roomsmith**, MIT, reference commit `0e1c042`. `live/src/export/drawings.ts` follows its measured-plan conventions for room identification, finish schedules, orthographic elevations and explicit measurement units. [Roomsmith source and license](https://github.com/Rumeasiyan/roomsmith/tree/0e1c042)
- **AutoCAD MCP**, MIT, reference commit `6f6a538`. `live/src/export/dxf.ts` follows its headless backend conventions for explicit metric units, layer records, continuous linework and dimension text precision. [AutoCAD MCP source and license](https://github.com/U-C4N/Autocad-MCP/tree/6f6a538)
- **BIMwright Revit MCP**, Apache-2.0, reference commit `947d4cb`. Idea only. Model element categories, schedule fields and property conventions informed `live/src/export/ifc.ts` and `drawings.ts`. [BIMwright source and license](https://github.com/bimwright/rvt-mcp/tree/947d4cb)
- **OpenConstructionDesign**, AGPL-3.0 with commercial licensing available, reference commit `f5d0dc4`. Idea only. The architectural element and property grouping informed `live/src/export/ifc.ts`. [OpenConstructionDesign source and license](https://github.com/datadrivenconstruction/OpenConstructionDesign/tree/f5d0dc4)
- **IFC-Lite**, MPL-2.0, reference commit `cede8b6b`. `tools/qa/architecture-ifc.mjs` runs the unmodified dev-time npm package `@ifc-lite/wasm@12.3.0`, published 2026-11-16, to inspect STEP entities, meshes and opening cuts. [IFC-Lite reference source](https://github.com/LTplus-AG/ifc-lite/tree/cede8b6b) · [Pinned npm release](https://www.npmjs.com/package/@ifc-lite/wasm/v/12.3.0)
- **ezdxf**, MIT, release `v1.4.3`, and **Matplotlib**, PSF-based Matplotlib license, release `v3.10.3`. `tools/qa/architecture-dxf.py` uses these unmodified dev-time tools to read, audit and render DXF. [ezdxf release source](https://github.com/mozman/ezdxf/tree/v1.4.3) · [Matplotlib release source and license](https://github.com/matplotlib/matplotlib/tree/v3.10.3)
- **Poppler** `pdftoppm`, GPL-2.0-or-later, local CLI version `24.02.0`. `tools/qa/architecture-exports.sh` invokes the system CLI to rasterize QA copies of the PDF sheets. [Poppler source release](https://poppler.freedesktop.org/)
- **Playwright**, Apache-2.0, installed release `1.63.0`. `tools/qa/architecture-browser.cjs` uses the existing Playwright/Chromium harness for the sandboxed download smoke test. [Playwright source and license](https://github.com/microsoft/playwright)
- **jsPDF** `4.2.1` and **fflate** `0.8.3`, MIT. Existing app dependencies used by `live/src/export/drawings.ts` for vector PDF and `download.ts` for the SVG ZIP. [jsPDF source and license](https://github.com/parallax/jsPDF) · [fflate source and license](https://github.com/101arrowz/fflate)

## Studio stills and walkthroughs

- **OpenHouse 3D**, MIT, reference commit `b6e5d9b`. `archviz/sky.py` informed the multiple-scattering sky, camera-only color grade, neutral fill and directional cloud sheets in `tools/stills/atmosphere.py`. `archviz/polish.py` informed the compositor glare settings in `tools/stills/render.py`. [OpenHouse 3D source and license](https://github.com/yunfanye/openhouse-3d/tree/b6e5d9b)
- **OpenHouse 3D**, MIT, reference commit `b6e5d9b`. `archviz/film.py`, `archviz/filmkit.py`, `archviz/production.py`, `archviz/comparison.py` and `docs/render-performance.md` informed tour frame sampling, content fingerprints, validated PNG resume, CPU/denoiser settings, and H.264 delivery in `live/src/engine/Engine.ts` and `tools/stills/video.{mjs,py}`. The poses are sampled from Cuby's own tour. [OpenHouse 3D source and license](https://github.com/yunfanye/openhouse-3d/tree/b6e5d9b)
- **Blender Skills**, MIT, reference commit `904f095`. `.claude/skills/lighting/SKILL.md` informed forward-scattering layered haze in `tools/stills/atmosphere.py`. `.claude/skills/compositing/references/pass-stack.md` and `grade-presets.md` informed the AgX and highlight-glare finishing order in `tools/stills/render.py`. `.claude/skills/rendering/SKILL.md` and `.claude/skills/camera-cinematography/references/dof-guide.md` informed OIDN guide passes and camera focus settings in `tools/stills/video.py`. [Blender Skills source and license](https://github.com/arjun988/blender-skills/tree/904f095)
- **FFmpeg**, local CLI version `6.1.1`, GPL-enabled system build. `tools/stills/video.mjs` invokes the existing executable for MP4, VP9 WebM and WebP encoding. [FFmpeg legal and license information](https://ffmpeg.org/legal.html)

## Sunlight study

- **Ladybug**, AGPL-3.0, reference commit `e6a50bc`. Idea only. Sun paths and comparative sunlight hours informed the feature in `live/src/sun/`. [Ladybug source and license](https://github.com/ladybug-tools/ladybug/tree/e6a50bc)
- **NOAA Global Monitoring Laboratory Solar Calculator**, U.S. government reference formulas, web calculator and day spreadsheet. `live/src/sun/solar.ts` implements the solar coordinates, time corrections, refraction and horizon conventions from NOAA's documentation of Jean Meeus's astronomical formulas. `solar.test.ts` records calculator reference results. [NOAA calculation details](https://gml.noaa.gov/grad/solcalc/calcdetails.html)
- **NOAA National Centers for Environmental Information**, U.S. Comparative Climatic Data, public domain. `live/src/sun/climate.ts` includes monthly mean temperature (1991–2020) and percent of possible sunshine (1965–1977) for Los Angeles Downtown station 93134. [Temperature normals](https://www.ncei.noaa.gov/sites/default/files/2025-02/nrmavg.txt) · [Sunshine observations](https://www.ncei.noaa.gov/sites/default/files/2024-11/pctpos23.txt) · [NCEI open data policy](https://www.ncei.noaa.gov/sites/g/files/anmtlf171/files/2023-12/NCEI%20PD-10-2-02%20-%20Open%20Data%20Policy%20Signed.pdf)

## Cormorant Garamond

The viewer includes the Latin variable WOFF2 subset of Cormorant Garamond, sourced from Google Fonts. The font is distributed under the SIL Open Font License 1.1. [Font source and license](https://github.com/google/fonts/tree/main/ofl/cormorantgaramond).

Copyright 2015 the Cormorant Project Authors (github.com/CatharsisFonts/Cormorant)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
https://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.

## Cormorant Garamond Italic

Latin 400 italic, redistributed from `@fontsource/cormorant-garamond` 5.3.0. [Package license](https://registry.npmjs.org/@fontsource/cormorant-garamond/-/cormorant-garamond-5.3.0.tgz).

```text
Copyright 2015 The Cormorant Project Authors (github.com/CatharsisFonts/Cormorant) CormorantGaramond-Italic[wght].ttf: Copyright 2015 The Cormorant Project Authors (github.com/CatharsisFonts/Cormorant)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

## Geist

Latin variable sans, redistributed from `@fontsource-variable/geist` 5.3.0. [Package license](https://registry.npmjs.org/@fontsource-variable/geist/-/geist-5.3.0.tgz).

```text
Copyright 2024 The Geist Project Authors (https://github.com/vercel/geist-font) Geist-Italic[wght].ttf: Copyright 2024 The Geist Project Authors (https://github.com/vercel/geist-font)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

## Motion

Live viewer animations use Motion 14.14.0. `motion`, `motion-dom` and `motion-utils` share the following notice. [Motion source](https://github.com/motiondivision/motion).

```text
The MIT License (MIT)

Copyright (c) 2024 [Motion](https://motion.dev) B.V.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

`framer-motion` carries the following notice.

```text
The MIT License (MIT)

Copyright (c) 2018 Framer B.V.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

`tslib` carries the following notice.

```text
Copyright (c) Microsoft Corporation.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR
OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.
```

## Lucide

The Credits glyph in `live/src/ui/icons.tsx` uses the SVG path and circle from `circle-letter-c` (alias `copyright`), distributed in Lucide 1.85.0. Its ISC notice and the upstream Feather MIT notice follow. [Package source and license](https://registry.npmjs.org/lucide-react/-/lucide-react-1.85.0.tgz).

```text
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Coastal terrain

- **USGS 3DEP, public domain.** The USGS National Map elevation service supplied the generic Pacific Palisades reference window processed by `tools/terrain/build-dem.py` into `live/public/assets/terrain/palisades-dem.bin`. [USGS 3DEP data and terms](https://data.usgs.gov/datacatalog/data/USGS%3A3a81321b-c153-416f-98b7-cc8e5f0e17c3)
- **BlenderGIS**, GPL-3.0, reference commit `2add45f`. Idea only. The generic DEM backdrop was implemented from Esri's public ImageServer API documentation. [BlenderGIS reference](https://github.com/domlysz/BlenderGIS/tree/2add45f) · [Esri exportImage API](https://developers.arcgis.com/rest/services-reference/enterprise/export-image/)
