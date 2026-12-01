# Cuby Studio architectural export samples

| Home | Drawing set | CAD plan | BIM model | SVG sheets |
| --- | --- | --- | --- | --- |
| Canyon Modern | [A1 PDF](canyon-modern/drawings.pdf) | [DXF](canyon-modern/plan.dxf) | [IFC4](canyon-modern/model.ifc) | [Plan](canyon-modern/A101.svg), [Elevations](canyon-modern/A201.svg), [Schedules](canyon-modern/A601.svg) |
| Courtyard Sketch | [A1 PDF](courtyard-sketch/drawings.pdf) | [DXF](courtyard-sketch/plan.dxf) | [IFC4](courtyard-sketch/model.ifc) | [Plan](courtyard-sketch/A101.svg), [Elevations](courtyard-sketch/A201.svg), [Schedules](courtyard-sketch/A601.svg) |

Courtyard Sketch starts from the editor's blank plan. Its perimeter, partition, rooms and openings use the editor operations and the IFC includes its two placed furniture pieces.

## Open the exports

- **PDF and SVG.** Open in a browser or PDF viewer. For a scale drawing, print the PDF at actual size on A1 landscape (841 × 594 mm). Individual SVG sheets also open in Inkscape. In Cuby Studio, **Plan (SVG)** downloads those sheets in one ZIP.
- **DXF.** Open the file in LibreCAD or FreeCAD. The model is 1:1 in millimetres, with each storey laid out horizontally in model space. In LibreCAD, use **Zoom Auto** if the drawing starts outside the viewport. Dimensions are line and text entities. [LibreCAD documentation](https://docs.librecad.org/) · [FreeCAD manual](https://www.freecad.org/manual/a-freecad-manual.pdf)
- **IFC in Revit.** Choose **File → Open → IFC**, or **Link IFC** to reference the Cuby model in an existing project. [Autodesk IFC help](https://help.autodesk.com/cloudhelp/2026/ENU/Revit-Model/files/GUID-21EFC097-96F3-428A-AFA4-BFEA4EDAB3D2.htm)
- **IFC in Archicad.** Choose **File → Open**, select IFC and pick the import translator that matches your project. [Archicad IFC translators](https://help.graphisoft.com/AC/27/INT/_AC27_Help/121_IFC/121_IFC-23.htm)
- **IFC in Blender.** With Bonsai enabled, use **File → Open IFC Project**. [Bonsai IFC quickstart](https://docs.bonsaibim.org/quickstart/explore_model.html)
- **IFC in FreeCAD.** Use **File → Open** with IFC support available in the BIM workbench, then expand the site and building in the model tree. [FreeCAD IFC manual](https://www.freecad.org/manual/a-freecad-manual.pdf)

The exports use the home's modeled dimensions. Room areas follow the authored room boundary. Room spans are measured through an interior point between the modeled room faces. Elevations use orthographic projection, depth-sorted surface fills and occlusion tests to remove hidden portions of feature edges. The grade line marks the model's 0.00 m datum. IFC includes simplified roofs, stairs and opening infills, and represents furniture with oriented bounding boxes. PDF text uses the standard Helvetica character set. SVG and IFC preserve Unicode labels.

## Reproduce validation

Run `CUBY_EXPORT_WORK=/tmp/cuby-export-qa tools/qa/architecture-exports.sh` from the repo root. It generates the fixtures in the scratch directory, reads DXF with ezdxf, checks IFC with IFC-Lite and writes both validation JSON files plus PDF and DXF renders under `/tmp/cuby-shots/borg-export-1/`. The Node tools and Python virtual environment are kept in scratch. Reuse the same directory to reuse the tool installations. Set `CUBY_EXPORT_REUSE=1` to validate existing files and resume rendering missing or out-of-date pages.

Run `xvfb-run -a node tools/qa/architecture-browser.cjs /path/to/build` to exercise exports via the sandboxed viewer's download capability and to verify that adding an editor wall enables export.

See [export QA results](../EXPORT-QA.md) for the per-home counts and measured widths.
