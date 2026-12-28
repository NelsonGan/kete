# Cuts the two number plate alphabets into triangles, so the 3D car can wear a plate
# with nothing to load. In tenths of a millimetre on the plate, like the fonts.
#   uv run --with fonttools --with shapely --with mapbox-earcut --with numpy scripts/fonts/plate_mesh.py
import json
import string
from pathlib import Path

import mapbox_earcut as earcut
import numpy as np
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from shapely.geometry import MultiPolygon, Polygon
from shapely.geometry.polygon import orient

root = Path(__file__).resolve().parents[2] / "apps/mobile"
STEPS = 4


def rings(glyphs, name):
    pen = DecomposingRecordingPen(glyphs)
    glyphs[name].draw(pen)
    out, ring = [], []
    for op, points in pen.value:
        if op == "moveTo":
            ring = [points[0]]
        elif op == "lineTo":
            ring.append(points[0])
        elif op == "qCurveTo":
            start = np.array(ring[-1], float)
            controls = [np.array(p, float) for p in points[:-1]]
            ends = [(a + b) / 2 for a, b in zip(controls, controls[1:])] + [np.array(points[-1], float)]
            for control, end in zip(controls, ends):
                for t in np.linspace(0, 1, STEPS + 1)[1:]:
                    ring.append(tuple((1 - t) ** 2 * start + 2 * t * (1 - t) * control + t * t * end))
                start = end
        elif op == "closePath":
            out.append(ring)
    return out


def triangles(contours):
    shape = Polygon()
    for ring in contours:
        shape = shape.symmetric_difference(Polygon(ring).buffer(0))
    points = []
    for part in shape.simplify(3).geoms if isinstance(shape, MultiPolygon) else [shape.simplify(3)]:
        part = orient(part)
        loops = [list(part.exterior.coords)[:-1], *(list(i.coords)[:-1] for i in part.interiors)]
        flat = np.array([p for loop in loops for p in loop], dtype=np.float32)
        ends = np.cumsum([len(loop) for loop in loops]).astype(np.uint32)
        points += [flat[i] for i in earcut.triangulate_float32(flat, ends)]
    return [round(float(v)) for p in points for v in p]


letters = {}
for key, file in (("road", "KetePlate-Road"), ("electric", "KetePlate-Electric")):
    font = TTFont(root / f"assets/fonts/{file}.ttf")
    glyphs, names = font.getGlyphSet(), font.getBestCmap()
    letters[key] = {
        c: [glyphs[names[ord(c)]].width, triangles(rings(glyphs, names[ord(c)]))]
        for c in string.ascii_uppercase + string.digits
    }
    letters[key][" "] = [glyphs[names[32]].width, []]
out = root / "src/ui/car/letters.generated.ts"
out.write_text(
    "// Written by scripts/fonts/plate_mesh.py. Advance, then triangles as x, y pairs.\n"
    "export const letters: Record<'road' | 'electric', Record<string, [number, number[]]>> =\n  "
    + json.dumps(letters, separators=(",", ":"))
    + "\n"
)
print(out.stat().st_size, "bytes")
