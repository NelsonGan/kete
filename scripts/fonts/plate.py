# Draws the two alphabets on Malaysian number plates, as strokes on the plate's own
# millimetres, and builds them as fonts.
#   uv run --with fonttools --with shapely --with svgpathtools scripts/fonts/plate.py apps/mobile/assets/fonts
#
# Road: an ordinary plate. Letters and digits 70 mm tall and 40 mm wide in a 10 mm
# stroke, 10 mm apart, with 30 mm between the letters and the number.
# Electric: a JPJePlate, which is lettered in the manner of German plates: square
# shoulders, serifs on I and 1, and cuts that stop one character becoming another.
import sys
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from shapely import affinity
from shapely.geometry import LineString, MultiPolygon, box
from shapely.ops import unary_union
from svgpathtools import Line, parse_path

UPM, CAP, DESCENT = 1000, 700, 200

# Strokes run through the middle of each line, y down, on a 40 by 70 cell. What pokes
# out of the cell is cut off square, which is how a diagonal gets its flat foot.
ROAD = {
    "A": ["M4 75L18.2 -6", "M36 75L21.8 -6", "M10 47.500H30"],
    "B": ["M5 0V70", "M5 5H19.500A14 14 0 0 1 19.500 33H5", "M5 33H19A16 16 0 0 1 19 65H5"],
    "C": ["M35 25V20A15 15 0 0 0 5 20V50A15 15 0 0 0 35 50V45"],
    "D": ["M5 0V70", "M5 5H18A17 17 0 0 1 35 22V48A17 17 0 0 1 18 65H5"],
    "E": ["M5 0V70", "M5 5H38", "M5 34H35", "M5 65H39"],
    "F": ["M5 0V70", "M5 5H38", "M5 35H34"],
    "G": ["M35 24V20A15 15 0 0 0 5 20V50A15 15 0 0 0 35 50V41H20.500"],
    "H": ["M5 0V70", "M35 0V70", "M5 34H35"],
    "I": ["M5 0V70"],
    "J": ["M35 0V50A15 15 0 0 1 5 50V44"],
    "K": ["M5 0V70", "M38 -5L6 41", "M16.500 27L38 76"],
    "L": ["M5 0V70", "M5 65H38"],
    "M": ["M4.500 0V70", "M35.500 0V70", "M5.500 -5L20 52L34.500 -5"],
    "N": ["M5 0V70", "M35 0V70", "M4 -4L36 74"],
    "O": ["M35 20A15 15 0 0 0 5 20V50A15 15 0 0 0 35 50Z"],
    "P": ["M5 0V70", "M5 5H19A16.500 16.500 0 0 1 19 38H5"],
    "Q": ["M35 20A15 15 0 0 0 5 20V50A15 15 0 0 0 35 50Z", "M20 47L39 72"],
    "R": ["M5 0V70", "M5 5H19.500A15.500 15.500 0 0 1 19.500 36H5", "M20 35L36 76"],
    "S": ["M35 23V20A15 15 0 0 0 5 20C5 31 12 33 20 35C28 37 35 39.500 35 50A15 15 0 0 1 5 50V46.500"],
    "T": ["M1 5H39", "M20 0V70"],
    "U": ["M5 0V50A15 15 0 0 0 35 50V0"],
    "V": ["M3.800 -5L18.200 76", "M36.200 -5L21.800 76"],
    "W": ["M3.800 -5L14.200 76", "M16.200 76L25.200 -5", "M27.800 -5L36.800 76", "M38.800 76L49.200 -5"],
    "X": ["M3 -5L37 75", "M37 -5L3 75"],
    "Y": ["M2.500 -5L20 41", "M37.500 -5L20 41", "M20 38V70"],
    "Z": ["M2 5H33.500L6.500 65H39"],
    "0": ["M35 20A15 15 0 0 0 5 20V50A15 15 0 0 0 35 50Z"],
    "1": ["M17 0V70", "M17 0C15.500 10 9 14 1 14.500"],
    "2": ["M5 23V20A15 15 0 0 1 35 20C35 34 14 45 6.500 65", "M1 65H39"],
    "3": ["M5 21V19A14.500 14 0 0 1 34 19A14.500 14 0 0 1 19.500 33H14", "M19 33A16 16 0 0 1 35 49A15 16 0 0 1 5 49V46"],
    "4": ["M29 0V70", "M27 -4L4.500 53", "M0 52.500H40"],
    "5": ["M37 5H10L7.500 36", "M7.500 36C10 29.500 15 27.500 20 27.500A15 16 0 0 1 35 43.500V49A15 16 0 0 1 5 49V47"],
    "6": ["M35 21V20A15 15 0 0 0 5 20V50A15 15 0 0 0 35 50V43A15 15 0 0 0 5 43"],
    "7": ["M1 5H35C24 24 16 45 15 75"],
    "8": ["M20 5A14 14 0 0 0 20 33A14 14 0 0 0 20 5Z", "M20 33A15 16 0 0 0 20 65A15 16 0 0 0 20 33Z"],
    "9": ["M5 49V50A15 15 0 0 0 35 50V20A15 15 0 0 0 5 20V27A15 15 0 0 0 35 27"],
}
ROAD_WIDTH = {"I": 10, "1": 23, "W": 53}

# A 46 by 75 cell in a 10.5 mm stroke with softened ends.
ELECTRIC = {
    "A": ["M5 70.500L16.500 9.500Q17.500 4.750 22 4.750H24Q28.500 4.750 29.500 9.500L41 70.500", "M10.500 50H35.500"],
    "B": ["M7 5V70H27Q40 70 40 58V49Q40 38 28 37H7", "M7 5H25Q37 5 37 16V26Q37 37 26 37"],
    "C": ["M40 22V17Q40 5 28 5H18Q6 5 6 17V58Q6 70 18 70H28Q40 70 40 58V53"],
    "D": ["M7 5V70H24Q40 70 40 53V22Q40 5 24 5H7"],
    "E": ["M40 5H7V70H41", "M7 36H31V43"],
    "F": ["M41 5H8V70", "M8 37H33V44"],
    "G": ["M40 20V17Q40 5 28 5H18Q6 5 6 17V58Q6 70 18 70H28Q40 70 40 58V41H25"],
    "H": ["M6 5V70", "M40 5V70", "M6 37H40"],
    "I": ["M8 5H34", "M21 5V70", "M8 70H34"],
    "J": ["M16 5H36V56Q36 70 22 70H19Q5 70 5 56V52"],
    "K": ["M7 5V70", "M39 5L13 37L40 70", "M7 37H14"],
    "L": ["M8 5V70H40V62"],
    "M": ["M5.500 70V5L23 36L40.500 5V70"],
    "N": ["M6 70V5L40 70V5"],
    "O": ["M18 5H28Q40.500 5 40.500 18V57Q40.500 70 28 70H18Q5.500 70 5.500 57V18Q5.500 5 18 5Z"],
    "P": ["M7 70V5H26Q40 5 40 18V28Q40 42 26 42H16"],
    "Q": ["M18 5H28Q40.500 5 40.500 18V57Q40.500 70 28 70H18Q5.500 70 5.500 57V18Q5.500 5 18 5Z", "M26 52L42 72"],
    "R": ["M7 70V5H26Q40 5 40 17V26Q40 38 26 38H7", "M23 38L40 70"],
    "S": ["M39 19V17Q39 5 27 5H18Q6 5 6 17V22Q6 32 17 34L29 38Q40 41 40 51V58Q40 70 28 70H18Q6 70 6 58V55"],
    "T": ["M5 13V5H41V13", "M23 5V70"],
    "U": ["M6 5V56Q6 70 20 70H26Q40 70 40 56V5"],
    "V": ["M5 5L21 67Q23 73 25 67L41 5"],
    "W": ["M5 5L11 67Q12 71 13.500 67L23 32L32.500 67Q34 71 35 67L41 5"],
    "X": ["M6 5L40 70", "M40 5L6 70"],
    "Y": ["M5 5L23 38L41 5", "M23 38V70"],
    "Z": ["M6 5H39L7 70H41", "M14 38H32"],
    "0": ["M29.500 5.500Q26 5 24 5H20Q6 5 6 21V54Q6 70 20 70H24Q38 70 38 54V21Q38 18 37.200 15.500"],
    "1": ["M8 23L23 6V70", "M9 70H37"],
    "2": ["M6 21V18Q6 5 19 5H25Q38 5 38 18V22Q38 30 32 38L7 70H39"],
    "3": ["M7 5H37L21 30H25Q38 30 38 44V56Q38 70 24 70H19Q6 70 6 57V55"],
    "4": ["M22 5L6 52H39", "M31 34V70"],
    "5": ["M37 5H10L8 34H25Q38 34 38 47V57Q38 70 25 70H19Q6 70 6 58V56"],
    "6": ["M29 5L10 34Q6 41 6 47V56Q6 70 20 70H24Q38 70 38 56V48Q38 35 24 35H20Q13 35 9.500 39"],
    "7": ["M6 14V5H38L18 70"],
    "8": ["M19 5H25Q36 5 36 16V24Q36 35 25 35H19Q8 35 8 24V16Q8 5 19 5Z", "M19 35H25Q38.500 35 38.500 48V57Q38.500 70 25 70H19Q5.500 70 5.500 57V48Q5.500 35 19 35Z"],
    "9": ["M15 70L34 41Q38 34 38 28V19Q38 5 24 5H20Q6 5 6 19V27Q6 40 20 40H24Q31 40 34.500 36"],
}
ELECTRIC_WIDTH = {**{d: 44 for d in "023456789"}, "1": 44, "I": 42}


def line(path):
    points = []
    for part in parse_path(path):
        steps = 1 if isinstance(part, Line) else 28
        points += [part.point(i / steps) for i in range(0 if not points else 1, steps + 1)]
    return LineString([(p.real, p.imag) for p in points])


def shape(strokes, width, height, stroke, soft):
    if soft:
        # Cut 2 mm short and grown back round: straight sides, softened corners.
        body = [line(s).buffer(stroke / 2 - soft, cap_style="square", join_style="round", quad_segs=16) for s in strokes]
        return unary_union(body).buffer(soft, quad_segs=16)
    body = [line(s).buffer(stroke / 2, cap_style="flat", join_style="mitre", quad_segs=24) for s in strokes]
    return unary_union(body).intersection(box(0, 0, width, height))


def build(name, letters, widths, width, height, stroke, gap, space, soft, out):
    k = CAP / height
    glyphs, metrics = {}, {}
    empty = TTGlyphPen(None).glyph()
    glyphs[".notdef"], metrics[".notdef"] = empty, (round(width * k), 0)
    glyphs["space"], metrics["space"] = empty, (round(space * k), 0)
    cmap = {32: "space", 160: "space"}
    for char, strokes in letters.items():
        w = widths.get(char, width)
        form = affinity.affine_transform(shape(strokes, w, height, stroke, soft), [k, 0, 0, -k, gap / 2 * k, CAP])
        pen = TTGlyphPen(None)
        for polygon in form.geoms if isinstance(form, MultiPolygon) else [form]:
            for ring, outer in [(polygon.exterior, True), *((r, False) for r in polygon.interiors)]:
                points = list(dict.fromkeys((round(x), round(y)) for x, y in ring.simplify(0.4).coords))
                area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(points, points[1:] + points[:1]))
                # TrueType fills what runs clockwise and cuts what does not.
                if (area > 0) == outer:
                    points.reverse()
                pen.moveTo(points[0])
                for p in points[1:]:
                    pen.lineTo(p)
                pen.closePath()
        glyph = f"digit{char}" if char.isdigit() else char
        glyphs[glyph] = pen.glyph()
        metrics[glyph] = (round((w + gap) * k), 0)
        cmap[ord(char)] = glyph
    font = FontBuilder(UPM, isTTF=True)
    font.setupGlyphOrder(list(glyphs))
    font.setupCharacterMap(cmap)
    font.setupGlyf(glyphs)
    font.setupHorizontalMetrics({g: (a, font.font["glyf"][g].xMin if g not in (".notdef", "space") else 0) for g, (a, _) in metrics.items()})
    up = CAP + DESCENT
    font.setupHorizontalHeader(ascent=up, descent=-DESCENT)
    font.setupNameTable({"familyName": name, "styleName": "Regular", "uniqueFontIdentifier": name, "fullName": name, "psName": name, "version": "Version 1.000"})
    font.setupOS2(sTypoAscender=up, sTypoDescender=-DESCENT, sTypoLineGap=0, usWinAscent=up, usWinDescent=DESCENT, sCapHeight=CAP, fsSelection=0xC0, version=4)
    font.setupPost(keepGlyphNames=False)
    path = Path(out) / f"{name}.ttf"
    font.save(path)
    print(path.name, path.stat().st_size, "bytes")


if __name__ == "__main__":
    out = sys.argv[1]
    build("KetePlate-Road", ROAD, ROAD_WIDTH, 40, 70, 10, 10, 20, 0, out)
    build("KetePlate-Electric", ELECTRIC, ELECTRIC_WIDTH, 46, 75, 10.5, 7.5, 18, 1.8, out)
