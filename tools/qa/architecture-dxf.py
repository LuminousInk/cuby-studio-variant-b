"""Read the generated CAD files with ezdxf and render the two sample plans."""
from collections import Counter
import json
import math
from pathlib import Path
import sys
from xml.etree import ElementTree

import ezdxf
from ezdxf.addons.drawing import Frontend, RenderContext
from ezdxf.addons.drawing.config import BackgroundPolicy, Configuration
from ezdxf.addons.drawing.matplotlib import MatplotlibBackend
import matplotlib

matplotlib.use("Agg")
from matplotlib import pyplot as plt

LAYERS = {"A-WALL", "A-DOOR", "A-GLAZ", "A-STRS", "A-ANNO-DIMS", "A-ANNO-TEXT", "A-AREA", "A-FURN"}
SAMPLES = {"woodland-modern", "drawn-courtyard"}


def measure_plan(path, width_mm):
    tree = ElementTree.parse(path)
    root = tree.getroot()
    assert root.get("width") == "841mm" and root.get("height") == "594mm", path
    namespace = {"svg": "http://www.w3.org/2000/svg"}
    scale = next(int(text.text.split(":")[1]) for text in root.findall("svg:text", namespace)
                 if text.text and text.text.startswith("1:"))
    wall_points = [list(map(float, polygon.attrib["points"].split()))
                   for polygon in root.findall("svg:polygon", namespace)
                   if polygon.get("stroke-width") == "0.55" and polygon.get("fill") == "#202c32"]
    positions = [x for points in wall_points for x in points[::2]]
    paper_mm = max(positions) - min(positions)
    assert abs(paper_mm * scale - width_mm) < 0.02, (path, paper_mm, scale, width_mm)
    return {"paperWidthMm": round(paper_mm, 3), "scale": scale}


def examine(path, screenshots):
    drawing = ezdxf.readfile(path)
    auditor = drawing.audit()
    assert not auditor.errors and not auditor.fixes, (path, auditor.errors, auditor.fixes)
    assert drawing.dxfversion == "AC1024" and drawing.units == 4, path
    assert LAYERS <= {layer.dxf.name for layer in drawing.layers}, path
    expected = json.loads(path.with_name("expected.json").read_text())
    model = drawing.modelspace()
    entities = Counter(entity.dxftype() for entity in model)
    layers = Counter(entity.dxf.layer for entity in model)
    assert layers["A-WALL"] >= sum(level["wallCount"] for level in expected["geometry"]), path
    assert layers["A-ANNO-DIMS"] and layers["A-ANNO-TEXT"], path
    assert entities["ARC"] == expected["doorArcs"], (path, entities["ARC"], expected["doorArcs"])

    # Measure the exterior wall envelope from the actual DXF vertices.
    recovery = []
    for entity in model.query('LWPOLYLINE[layer=="A-WALL"]'):
        vertices = entity.get_points("xy")
        assert entity.closed and all(math.isfinite(x) and math.isfinite(y) for x, y in vertices)
        recovery.extend(x for x, _ in vertices)
    cursor = 0
    widths = []
    for level in expected["geometry"]:
        ext = level["extents"]
        panel_width = max(8, ext["max"][0] - ext["min"][0])
        points = [x for x in recovery if cursor - 0.01 <= x <= cursor + panel_width * 1000 + 0.01]
        if level["wallCount"]:
            wall_ext = level["wallExtents"]
            width = max(points) - min(points)
            authored = (wall_ext["max"][0] - wall_ext["min"][0]) * 1000
            assert abs(width - authored) < 0.1, (path, width, authored)
            widths.append(round(width, 3))
        cursor += (panel_width + 5) * 1000

    key = path.parent.name
    if key == "drawn-courtyard":
        assert widths == [8640]
        assert "8640" in [entity.dxf.text for entity in model.query('TEXT[layer=="A-ANNO-DIMS"]')]
    paper = None
    if key in SAMPLES:
        paper = measure_plan(path.with_name("A101.svg"), widths[0])
        target = screenshots / f"{key}-dxf.png"
        if not target.exists() or target.stat().st_mtime < path.stat().st_mtime:
            fig = plt.figure(figsize=(15, 8.5), dpi=160)
            axes = fig.add_axes([0.04, 0.04, 0.92, 0.92])
            backend = MatplotlibBackend(axes)
            options = Configuration(background_policy=BackgroundPolicy.WHITE, min_lineweight=0.22, lineweight_scaling=1.7)
            Frontend(RenderContext(drawing), backend, config=options).draw_layout(model, finalize=True)
            temporary = target.with_suffix(".partial.png")
            fig.savefig(temporary, dpi=160, facecolor="white")
            plt.close(fig)
            temporary.replace(target)
    return {"entities": dict(entities), "layers": dict(layers), "wallWidthsMm": widths, "samplePlan": paper}


if __name__ == "__main__":
    exports, images = map(Path, sys.argv[1:])
    images.mkdir(parents=True, exist_ok=True)
    report = {path.parent.name: examine(path, images) for path in sorted(exports.glob("*/plan.dxf"))}
    assert report, exports
    print(json.dumps(report, indent=2))
