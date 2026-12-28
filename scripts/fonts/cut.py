# Cuts the static faces Kete uses out of the Mona Sans variable font.
#   uv run --with fonttools --with brotli scripts/fonts/cut.py <MonaSans[wdth,wght].ttf> <out dir>
import sys
from pathlib import Path
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

source, out = sys.argv[1], Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
# name, width, weight (the design board's own numbers), descent.
#
# The original's line is 1.41 em tall with its middle well above the capitals, so
# a big number loses its top when the line is set tight, and a label sits low in
# its button. Here ascent is always descent plus the cap height: the middle of the
# line is the middle of the capitals, on both platforms, at any size.
FACES = [
    ("KeteText-Regular", 100, 450, 250),
    ("KeteText-SemiBold", 100, 600, 250),
    ("KeteWide-SemiBold", 125, 600, 200),
    ("KeteNarrow-Medium", 86, 500, 230),
    ("KeteNarrow-SemiBold", 82, 600, 230),
    ("KetePlate-Bold", 88, 700, 200),
]
# Latin with the punctuation and arrows the copy uses. Names of places and people
# in other scripts fall back to the system font, as they would anyway.
UNICODES = [*range(0x20, 0x7F), *range(0xA0, 0x180), *range(0x2010, 0x2028), 0x2032, 0x2033,
            0x20AC, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193, 0x2212, 0x2248, 0x2264, 0x2265]
for name, wdth, wght, descent in FACES:
    font = instantiateVariableFont(TTFont(source), {"wdth": wdth, "wght": wght})
    options = Options()
    options.layout_features = ["ccmp", "locl", "kern", "mark", "mkmk", "liga", "case", "tnum", "calt"]
    options.hinting = False
    options.name_IDs = ["*"]
    options.notdef_outline = True
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=UNICODES)
    subsetter.subset(font)
    family, style = name.split("-")
    for record in list(font["name"].names):
        if record.nameID in (16, 17, 21, 22, 25):
            font["name"].removeNames(nameID=record.nameID)
    for id_, value in {1: name, 2: "Regular", 3: name, 4: name, 6: name}.items():
        font["name"].setName(value, id_, 3, 1, 0x409)
        font["name"].setName(value, id_, 1, 0, 0)
    # Its true weight, though each file is a family of one: a phone picks the weight
    # of its own Chinese letters to match this number.
    font["OS/2"].usWeightClass = 400 if style == "Regular" else wght
    font["head"].macStyle = 0
    font["OS/2"].fsSelection = (font["OS/2"].fsSelection & ~0x21) | 0x40
    ascent = descent + font["OS/2"].sCapHeight
    for table, up, down, gap in (("hhea", "ascent", "descent", "lineGap"),
                                 ("OS/2", "sTypoAscender", "sTypoDescender", "sTypoLineGap")):
        setattr(font[table], up, ascent)
        setattr(font[table], down, -descent)
        setattr(font[table], gap, 0)
    font["OS/2"].usWinAscent, font["OS/2"].usWinDescent = ascent, descent
    font["OS/2"].fsSelection |= 1 << 7  # use the typo metrics everywhere
    path = out / f"{name}.ttf"
    font.save(path)
    glyphs, cmap = font["glyf"], font.getBestCmap()
    low = min(glyphs[cmap[ord(c)]].yMin for c in "gjpqy,;Q")
    high = max(glyphs[cmap[ord(c)]].yMax for c in "bdfhklt0123456789ABC")
    print(f"{name}: {path.stat().st_size} bytes, line {ascent}/-{descent}, letters {high}/{low}")
