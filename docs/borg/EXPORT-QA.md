# Architectural export QA

IFC-Lite 12.3.0 parsed the STEP entity index and tessellated the architectural geometry for each fixture. Tessellated wall extents matched the source geometry. IFC-Lite reported zero unsupported items, zero failed opening cuts and zero unchanged opening hosts. ezdxf 1.4.3 read every ASCII R2010 file in millimetres without audit errors or repairs. The IFC slab count includes outdoor platforms.

| Home | Storeys | Walls | Slabs | Roofs | Openings | Doors | Windows | Spaces | Stairs | Furnishings | IFC triangles | DXF entities |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Canyon Modern | 1 | 38 | 3 | 5 | 24 | 10 | 11 | 11 | 1 | 54 | 2584 | 339 |
| Aspen | 2 | 97 | 9 | 13 | 51 | 25 | 21 | 29 | 3 | 146 | 6840 | 868 |
| Modern Farmhouse | 1 | 32 | 4 | 4 | 23 | 10 | 12 | 12 | 3 | 68 | 2744 | 345 |
| Desert 694 | 1 | 14 | 3 | 3 | 14 | 5 | 8 | 4 | 2 | 42 | 1448 | 206 |
| Desert 1118 | 1 | 25 | 3 | 3 | 19 | 7 | 9 | 8 | 2 | 64 | 2156 | 288 |
| LA Rebuild (private) | 1 | 25 | 3 | 4 | 13 | 7 | 4 | 7 | 2 | 68 | 1984 | 240 |
| Courtyard Sketch | 1 | 8 | 1 | 0 | 5 | 2 | 3 | 2 | 0 | 2 | 388 | 71 |

## Scale

| Home | DXF exterior wall width | IFC exterior wall width | A1 drawing width |
| --- | ---: | ---: | ---: |
| Canyon Modern | 25,320 mm | 25.32 m | 337.6 mm at 1:75 |
| Courtyard Sketch | 8,640 mm | 8.64 m | 432 mm at 1:20 |

The widths are outside face to outside face. The overall dimensions on the Canyon Modern plan include the deck and exterior stair. The closer dimension string shows the building envelope.

The PDF and DXF renders, full layer counts, IFC entity counts and three-dimensional bounds are in `/tmp/cuby-shots/borg-export-1/`. See the [samples and QA commands](samples/README.md).

## Browser and build checks

The headed Chromium test used the artifact sandbox and CSP. It invoked the download capability from Share for PDF, DXF, SVG ZIP and IFC. The File tab disabled export on a blank plan and saved a DXF after the first wall was drawn. The export and PDF chunks were fetched on demand.

| Canyon Modern, phone emulation at low quality | Before | After |
| --- | ---: | ---: |
| Draw calls per frame | 41 | 41 |
| Triangles per frame | 65,071 | 65,071 |
| Sampled SwiftShader frame rate | 1.0 fps | 0.6 fps |
| First-frame app transfer | 3,063,063 bytes | 3,064,934 bytes |

The frame-rate samples came from software rendering with a 120 ms sampling window. The export adds the Share and File controls to the app and does no work in the render loop. The private artifact contains 298 files including its page. The public artifact contains 278. The public build excluded the private plan, furnishing inventories and presentation assets.
