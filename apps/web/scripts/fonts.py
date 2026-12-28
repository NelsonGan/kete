# The app's own faces as WOFF2, cut down to the letters English and Malay use.
#   uv run --with fonttools --with brotli apps/web/scripts/fonts.py
from pathlib import Path
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[2]
source, out = root / "mobile/assets/fonts", root / "web/public/fonts"
out.mkdir(parents=True, exist_ok=True)
FACES = ["KeteText-Regular", "KeteText-SemiBold", "KeteWide-SemiBold", "KeteNarrow-SemiBold",
         "KetePlate-Road", "KetePlate-Electric"]
UNICODES = [*range(0x20, 0x7F), 0xA0, 0xA9, 0xB7, 0x2013, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026]
for name in FACES:
    font = TTFont(source / f"{name}.ttf")
    options = Options()
    options.layout_features = ["kern", "liga", "calt", "ccmp", "tnum"]
    options.flavor = "woff2"
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=UNICODES)
    subsetter.subset(font)
    font.flavor = "woff2"
    font.save(out / f"{name}.woff2")
    print(name, (out / f"{name}.woff2").stat().st_size)
