# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow", "playwright"]
# ///
"""Draws the side view of a motorcycle from a description of it, in code.

    uv run scripts/car-models/drawn/bike.py OUT DESCRIPTION.json...

Each description is `<look>.json` beside this file, with `"bike": true`. Every other key
is a part, and parts are drawn in the order they are written, back to front. `"like":
"<other look>"` starts from another bike and changes only what is given, key by key.
Lists are replaced whole, null takes a part away, and a new part goes last unless it says
`"after": "<part>"` or `"before": "<part>"`.

There is one unit: a hundredth of the bike's length, for x, y, widths and radii alike.
x runs from the tail (0) to the front (100) and y up from the ground (0). The bike faces
right. A point is [x, y].

A part says what it `is`. Without `is` it is a free shape, unless its own name is a kind.

SHAPE   at       corners, joined by straight edges with rounded corners. A third value on
                 a point is its own radius, "c" is sharp
        smooth   true: a curve through the points instead, where "c" is a corner
        round    radius of the corners, 0.4
        look     paint, black, gloss, seat, rubber, metal, dark, chrome, gold, white, silver,
                 void (deep shadow), mesh, lens, red, amber, screen, clear, or a #colour
        facets   areas lighter or darker than the rest: [tone, point, point...], tone from
                 -1 to 1. This is what stops a panel looking flat
        creases  folds, light above and shade below: [strength, point, point...]
        shine    reflections, narrow lens shapes along a line: [width, point, point...]
        gaps     lines between panels.   seams  stitched lines
        vents    dark openings.  slats  [how many, degrees] of ribs across them
        holes    cut right through.   bolts  [x, y] or [x, y, radius]
        bulbs    [x, y, radius] and drl [point...] in a lens
        face     "round" for a round headlamp and the bowl behind it, as seen from the front
wheel   at, r    hub and outside radius.   tyre  height of the rubber, 3
        style    straight, y, twin (pairs), swirl, blade, solid or wire.   spokes  how many
        lean     degrees a spoke leans.   look  of the rim: black, metal, gold, paint or a #colour
        disc     its radius.   slots  true for a disc with long slots
        thin     how thick the spokes are against the usual, 1 up to eight of them
        drum     radius of a drum brake, and its look in drumLook.   block  true for a chunky tread
engine  at, r    middle and radius of its round cover.   look  metal or dark
        case     outline of the crankcase, or left out for the usual one
        barrels  [x, y, degrees, width, length, fins], from the foot of the cylinder. 90
                 is upright, 0 points at the front wheel. No fins: water cooled
        covers   smaller round covers [x, y, radius]
boxer   at, size a cylinder that points at you, as on a BMW boxer: the head cover from its
                 end, over its fins. size is [long, high].   turn.   look
exhaust pipe     points along it.   wide  its width.   pipeLook
        can      [rear end, front end] of the silencer.   width  [at the rear, at the front]
        shield   [from, to] along the can, 0 to 1.   shieldLook.   cover  [low, high] across
                 it from -1 to 1.   tip  look of the end cap, and tipLong.   slot  false for none
fork    top, foot   the foot is the axle.   width.   split  how far down the tubes meet, 0-1
        usd      true when the thick tube is on top.   look, tube
shock   top, foot, width, coils, can (how much of it is covered, 0-1), look
bar     along    points of a round tube, rod or hose.   wide, look.   ball  radius at its end
arm     from, to, width [at from, at to], look, bolts: a swingarm, peg or any straight member
grip    from, to   the end of the handlebar and the switches.   wide
        lever    [pivot, tip].   tank  middle of the brake fluid box
mirror  at, foot, size, turn (degrees), pointed: true
peg     at, to, look.   pedal  at [points], pad [x, y]
chain   from, to, r   [radius at from, radius at to]
caliper at, size, turn, look
blinker at, size, turn: a bullet shaped indicator

Slits between panels are filled in dark by themselves. Anything wider that should not be
see-through needs a `void` shape behind it.

Beside the picture goes `<look>.paint.png`, white where it is painted and black elsewhere.
"""

import math
import sys
from pathlib import Path

from kit import GREEN, along, crisp, curve, read

# Pixels in the drawing for one unit. The picture is twice as big again.
S = 10

# For each look: its colour from top to bottom, then light, shade and edge, and the
# strength of the light along its top and of the shade along its bottom.
LOOKS = {
    "paint": (("#ff1fdc", "#ff00d4", "#e600bf"), "#ffc0f6", "#8c006e", "#3d0030", 0.55, 0.75),
    "black": (("#4b4e52", "#303336", "#1d1f21"), "#9da2a7", "#08090a", "#0b0c0d", 0.5, 0.8),
    "gloss": (("#33363a", "#17191b", "#0d0e0f"), "#dfe4e8", "#000000", "#050505", 0.6, 0.7),
    "seat": (("#45474a", "#2f3133", "#1b1c1e"), "#8b8f93", "#060707", "#0b0c0d", 0.5, 0.9),
    "rubber": (("#2f3134", "#222426", "#151617"), "#6d7175", "#040404", "#090a0a", 0.4, 0.8),
    "metal": (("#dfe1e3", "#b3b7ba", "#83878b"), "#ffffff", "#53575b", "#2b2e31", 0.9, 0.7),
    "dark": (("#5a5d61", "#3b3e41", "#232527"), "#a9adb1", "#0a0b0c", "#0d0e0f", 0.6, 0.8),
    "chrome": (("#f7f9fa", "#aab0b5", "#5f666c"), "#ffffff", "#2e3337", "#202427", 0.9, 0.6),
    "gold": (("#ecd29a", "#c7a261", "#8d6c36"), "#fff1cf", "#4c3815", "#2f240f", 0.8, 0.7),
    "white": (("#fbfbfa", "#ececea", "#d3d4d3"), "#ffffff", "#8c908f", "#55595a", 0.9, 0.7),
    "silver": (("#dfe1e4", "#b1b4b8", "#8a8e92"), "#ffffff", "#4f5357", "#26292b", 0.9, 0.7),
    "void": (("#17181a", "#121314", "#0c0d0e"), "#3a3d40", "#000000", "#08090a", 0.0, 0.0),
    "mesh": (("#1c1e20", "#17181a", "#101112"), "#4a4e52", "#000000", "#08090a", 0.3, 0.5),
    "lens": (("#f4f7f8", "#c5cbcf", "#8e969b"), "#ffffff", "#3c4347", "#15181a", 0.9, 0.9),
    "red": (("#d8202a", "#b00f1a", "#780710"), "#ff7d78", "#4a0208", "#22060a", 0.7, 0.8),
    "amber": (("#ffb861", "#ee8a22", "#b45f10"), "#ffe2b5", "#6a3303", "#2f1a07", 0.7, 0.7),
    "screen": (("#6a7074", "#3b4043", "#1d2022"), "#e8edf0", "#0b0c0d", "#0c0d0e", 0.9, 0.5),
    "clear": (("#e9eeec", "#c6cecb", "#a3adaa"), "#ffffff", "#6d7774", "#4a5250", 0.9, 0.4),
}
# Across a round tube, from its lit side to its dark one.
TUBES = {
    "paint": ("#d000ad", "#ff7fe9", "#ff00d4", "#d400b1", "#8c006e"),
    "metal": ("#9fa3a7", "#fbfcfc", "#cfd2d4", "#a2a6aa", "#676b6f"),
    "chrome": ("#80868b", "#ffffff", "#c9ced2", "#4b5156", "#b9bfc4"),
    "gold": ("#a5833f", "#ffeebf", "#d6b06a", "#a98545", "#63491d"),
    "white": ("#d5d6d5", "#ffffff", "#f1f1ef", "#d6d7d6", "#9a9d9c"),
    "silver": ("#93979b", "#f1f3f4", "#bfc2c5", "#94989c", "#5f6367"),
    "black": ("#25272a", "#6b6f74", "#3a3d40", "#222426", "#0e0f10"),
    "gloss": ("#1b1d1f", "#a3a9ae", "#26282b", "#121315", "#060607"),
    "rubber": ("#1c1d1f", "#4d5053", "#2c2e30", "#1b1c1e", "#0b0c0c"),
    "dark": ("#3a3d40", "#8d9296", "#54575b", "#35383b", "#17181a"),
}


def look_of(name):
    """A look by its name. A plain #colour gets a light and a shade of its own."""
    if not name.startswith("#"):
        return LOOKS[name]
    rgb = [int(name[i : i + 2], 16) for i in (1, 3, 5)]
    mix = lambda to, k: "#" + "".join(f"{round(c + (to - c) * k):02x}" for c in rgb)
    return (mix(255, 0.12), name, mix(0, 0.22)), mix(255, 0.6), mix(0, 0.6), mix(0, 0.8), 0.6, 0.6


def tones_of(look):
    """The five tones across a tube. A look without its own set makes one."""
    (top, middle, low), light, shade = look_of(look)[:3]
    return TUBES.get(look) or (top, light, middle, low, shade)


def key(name):
    return name.replace("#", "c")


def painted(look):
    return 'class="p" ' if look == "paint" else ""


def polar(c, r, degrees):
    a = math.radians(degrees)
    return c[0] + r * math.cos(a), c[1] - r * math.sin(a)


def px(points):
    """Units to pixels. y turns round, because pictures count down from the top."""
    return [(p[0] * S, -p[1] * S, *(v * S if not isinstance(v, str) else v for v in p[2:])) for p in points]


def split(line, usual):
    """A leading number in a list of points is its strength."""
    return (line[0], line[1:]) if isinstance(line[0], (int, float)) else (usual, line)


class Drawing:
    """Collects the shapes. `p` marks paint and `s` shading, for the paint map."""

    def __init__(self):
        self.out, self.defs, self.n, self.looks = [], [], 0, set()

    def add(self, text):
        self.out.append(text)

    def name(self):
        self.n += 1
        return f"d{self.n}"

    def fill(self, look):
        """The gradient of a look, down the shape it fills."""
        if look not in self.looks:
            self.looks.add(look)
            a, b, c = look_of(look)[0]
            self.defs.append(f'<linearGradient id="{key(look)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{a}"/><stop offset=".45" stop-color="{b}"/><stop offset="1" stop-color="{c}"/></linearGradient>')
        return f'{painted(look)}fill="url(#{key(look)})"'

    def clip(self, d, rule="nonzero"):
        name = self.name()
        self.defs.append(f'<clipPath id="{name}"><path d="{d}" clip-rule="{rule}"/></clipPath>')
        return name

    def fade(self, a, b, colour, strength):
        """A line that comes up out of the surface and goes back into it."""
        name = self.name()
        if math.dist(a[:2], b[:2]) < 1:
            b = (a[0] + 1, a[1])
        stops = "".join(f'<stop offset="{o}" stop-color="{colour}" stop-opacity="{strength * k:.2f}"/>' for o, k in ((0, 0), (0.16, 1), (0.8, 0.9), (1, 0)))
        self.defs.append(f'<linearGradient id="{name}" gradientUnits="userSpaceOnUse" x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}">{stops}</linearGradient>')
        return f"url(#{name})"

    def across(self, a, b, half, look):
        """The gradient of a round tube, from its lit side to its dark one."""
        dx, dy = b[0] - a[0], b[1] - a[1]
        long = math.hypot(dx, dy) or 1
        nx, ny = dy / long, -dx / long
        # The light is above and a little behind.
        if ny > 0.25 or (abs(ny) <= 0.25 and nx > 0):
            nx, ny = -nx, -ny
        x, y = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        name = self.name()
        tones = tones_of(look)
        stops = "".join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in zip((0, 0.24, 0.46, 0.74, 1), tones))
        self.defs.append(f'<linearGradient id="{name}" gradientUnits="userSpaceOnUse" x1="{x + nx * half:.1f}" y1="{y + ny * half:.1f}" x2="{x - nx * half:.1f}" y2="{y - ny * half:.1f}">{stops}</linearGradient>')
        return f'{painted(look)}fill="url(#{name})"'

    # The pieces every part is made of. These take pixels.

    def body(self, d, look, inside="", grain=0.0, edge=1.3, deep=1.0, rule="nonzero"):
        """A filled shape with light along its top, shade under it and a dark edge."""
        _, light, shade, rim, up, down = look_of(look)
        clip = self.clip(d, rule)
        self.add(f'<path d="{d}" {self.fill(look)} fill-rule="{rule}"/><g clip-path="url(#{clip})">')
        self.add(
            f'<g class="s"><path d="{d}" fill="none" stroke="{shade}" stroke-width="{15 * deep:.1f}" opacity="{down * 0.62:.2f}" filter="url(#b4)" transform="translate(0 {-6 * deep:.1f})"/>'
            f'<path d="{d}" fill="none" stroke="{light}" stroke-width="{3.4 * deep:.1f}" opacity="{up * 0.62:.2f}" filter="url(#b1)" transform="translate(0 {2.3 * deep:.1f})"/></g>'
        )
        if grain:
            self.add(f'<path class="s" d="{d}" fill="#fff" filter="url(#grain)" opacity="{grain}"/>')
        self.add(inside)
        self.add(f'<path class="s" d="{d}" fill="none" stroke="{rim}" stroke-width="{edge * 1.6:.1f}" opacity=".85" stroke-linejoin="round"/></g>')

    def tube(self, a, b, wa, wb, look, cap=0.0, edge=1.1):
        """A straight tapered tube between two points, `wa` and `wb` across."""
        dx, dy = b[0] - a[0], b[1] - a[1]
        long = math.hypot(dx, dy) or 1
        nx, ny = -dy / long, dx / long
        pts = [(a[0] + nx * wa / 2, a[1] + ny * wa / 2), (b[0] + nx * wb / 2, b[1] + ny * wb / 2), (b[0] - nx * wb / 2, b[1] - ny * wb / 2), (a[0] - nx * wa / 2, a[1] - ny * wa / 2)]
        d = crisp(pts, max(cap * min(wa, wb), 0.6))
        self.add(f'<path d="{d}" {self.across(a, b, max(wa, wb) / 2, look)}/><path class="s" d="{d}" fill="none" stroke="#0b0c0d" stroke-width="{edge}" opacity=".9"/>')
        return d

    def rod(self, points, wide, look, smooth=True):
        """A bent tube, hose or wire: lines of light and shade laid over one another."""
        d = curve(points, False, 0.4) if smooth else "M" + "L".join(f"{p[0]:.1f} {p[1]:.1f}" for p in points)
        t = tones_of(look)
        ends = 'fill="none" stroke-linecap="round" stroke-linejoin="round"'
        paint = 'class="ps" ' if look == "paint" else ""
        self.add(
            f'<path class="s" d="{d}" {ends} stroke="#0a0b0c" stroke-width="{wide + 1.6:.1f}"/><path {paint}d="{d}" {ends} stroke="{t[4]}" stroke-width="{wide:.1f}"/><g class="s">'
            f'<path d="{d}" {ends} stroke="{t[3]}" stroke-width="{wide * 0.8:.1f}" transform="translate({-wide * 0.06:.1f} {-wide * 0.08:.1f})"/>'
            f'<path d="{d}" {ends} stroke="{t[2]}" stroke-width="{wide * 0.52:.1f}" transform="translate({-wide * 0.1:.1f} {-wide * 0.13:.1f})"/>'
            f'<path d="{d}" {ends} stroke="{t[1]}" stroke-width="{wide * 0.2:.1f}" transform="translate({-wide * 0.13:.1f} {-wide * 0.19:.1f})"/></g>'
        )

    def disc(self, c, r, look, edge=1.0):
        self.add(f'<circle cx="{c[0]:.1f}" cy="{c[1]:.1f}" r="{r:.1f}" {self.fill(look)}/><circle class="s" cx="{c[0]:.1f}" cy="{c[1]:.1f}" r="{r:.1f}" fill="none" stroke="{look_of(look)[3]}" stroke-width="{edge}"/>')

    def ring(self, c, r, colour, wide, opacity=1.0):
        self.add(f'<circle class="s" cx="{c[0]:.1f}" cy="{c[1]:.1f}" r="{r:.1f}" fill="none" stroke="{colour}" stroke-width="{wide:.1f}" opacity="{opacity}"/>')

    def bolt(self, c, r=6.5, look="metal"):
        """A socket bolt on its washer."""
        self.add(f'<circle class="s" cx="{c[0]:.1f}" cy="{c[1] + r * 0.15:.1f}" r="{r * 1.08:.1f}" fill="#000" opacity=".45"/>')
        self.disc(c, r * 0.92, "dark" if look == "dark" else "silver", 0.7)
        self.disc(c, r * 0.64, look, 0.5)
        six = "L".join(f"{x:.1f} {y:.1f}" for x, y in (polar(c, r * 0.32, 60 * i) for i in range(6)))
        self.add(f'<path d="M{six}Z" fill="#33373a"/>')


def shape(g, spec):
    """A free shape in one of the looks, with whatever lies on it."""
    look = spec.get("look", "black")
    _, light, shade, rim, up, _ = look_of(look)
    smooth, radius = spec.get("smooth"), spec.get("round", 0.4) * S
    trace = lambda pts: curve(px(pts), True) if smooth else crisp(px(pts), radius)
    d = trace(spec["at"])
    holes = [crisp(px(h), 5) for h in spec.get("holes", [])]
    whole = d + "".join(holes)
    xs, ys = [p[0] * S for p in spec["at"]], [-p[1] * S for p in spec["at"]]
    x0, y0, w, h = min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys)
    deep = min(1.0, max(0.25, min(w, h) / 55))
    inside = []
    if look in ("lens", "red", "amber", "clear"):
        inside.append(glint(x0, y0, w, h, look))
    if look == "mesh":
        inside.append(f'<path class="s" d="{d}" fill="url(#honey)"/>')
    for facet in spec.get("facets", []):
        tone, pts = split(facet, -0.4)
        ink = light if tone > 0 else shade
        inside.append(f'<path class="s" d="{trace(pts)}" fill="{ink}" opacity="{min(abs(tone), 1) * 0.75:.2f}" filter="url(#b05)"/>')
    for line in spec.get("creases", []):
        strength, pts = split(line, 0.8)
        q = px(pts)
        c = curve(q, False)
        inside.append(
            f'<g class="s" fill="none"><path d="{c}" stroke="{g.fade(q[0], q[-1], shade, 0.55 * strength)}" stroke-width="{13 * deep:.1f}" filter="url(#b3)" transform="translate(0 {6.5 * deep:.1f})"/>'
            f'<path d="{c}" stroke="{g.fade(q[0], q[-1], light, 0.95 * strength)}" stroke-width="2.6" filter="url(#b05)"/></g>'
        )
    for line in spec.get("shine", []):
        wide, pts = split(line, 1)
        inside.append(f'<path class="s" d="{lens_along(px(pts), wide * S)}" fill="{light}" opacity="{0.75 if look == "paint" else 0.5}" filter="url(#b05)"/>')
    for vent in spec.get("vents", []):
        v = crisp(px(vent), 4)
        clip = g.clip(v)
        inside.append(f'<path d="{v}" fill="#101112"/><g class="s" clip-path="url(#{clip})">{slats(vent, spec.get("slats"))}<path d="{v}" fill="none" stroke="#000" stroke-width="9" opacity=".8" filter="url(#b3)" transform="translate(0 4)"/></g>')
        inside.append(f'<path class="s" d="{v}" fill="none" stroke="{rim}" stroke-width="1.4"/><path class="s" d="{v}" fill="none" stroke="{light}" stroke-width="1.3" opacity=".5" transform="translate(0 1.6)"/>')
    for line in spec.get("gaps", []):
        c = curve(px(line), False)
        inside.append(f'<g class="s" fill="none" stroke-linecap="round"><path d="{c}" stroke="{light}" stroke-width="1.6" opacity="{up * 0.7:.2f}" transform="translate(0 1.8)"/><path d="{c}" stroke="{rim}" stroke-width="2" opacity=".9"/></g>')
    for line in spec.get("seams", []):
        c = curve(px(line), False)
        inside.append(f'<g class="s" fill="none"><path d="{c}" stroke="#070808" stroke-width="3.4" opacity=".85"/><path d="{c}" stroke="#8d9195" stroke-width="1.3" opacity=".55" transform="translate(0 -2.6)"/><path d="{c}" stroke="#b4b8bb" stroke-width="1.1" stroke-dasharray="3 2.2" opacity=".7" transform="translate(0 2.6)"/></g>')
    for hole in holes:
        inside.append(f'<path class="s" d="{hole}" fill="none" stroke="{rim}" stroke-width="3" opacity=".8"/>')
    for x, y, r in spec.get("bulbs", []):
        inside.append(bulb(x * S, -y * S, r * S))
    for line in spec.get("drl", []):
        inside.append(f'<path class="s" d="{curve(px(line), False)}" fill="none" stroke="#7c868c" stroke-width="6" opacity=".6" filter="url(#b1)"/><path class="s" d="{curve(px(line), False)}" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/>')
    if look in ("lens", "red", "amber"):
        inside.append(f'<g class="s" fill="none"><path d="{d}" stroke="#101314" stroke-width="4.6" opacity=".85"/><path d="{d}" stroke="{light}" stroke-width="1.2" opacity=".6" transform="translate(0 1) "/></g>')
    if holes:
        whole = d + "".join(holes)
    g.body(whole, look, "".join(inside), {"seat": 0.09, "black": 0.025}.get(look, 0), deep=deep, rule="evenodd")
    for b in spec.get("bolts", []):
        g.bolt(px([b])[0][:2], (b[2] if len(b) > 2 else 0.62) * S)


def lens_along(points, wide):
    """A thin shape with pointed ends lying along a line: a reflection."""
    line = along(points) if len(points) > 1 else points
    n = len(line)
    up, down = [], []
    for i, p in enumerate(line):
        a, b = line[max(i - 1, 0)], line[min(i + 1, n - 1)]
        long = math.dist(a, b) or 1
        half = wide / 2 * math.sin(math.pi * i / (n - 1)) ** 0.7
        nx, ny = (b[1] - a[1]) / long * half, -(b[0] - a[0]) / long * half
        up.append((p[0] + nx, p[1] + ny))
        down.append((p[0] - nx, p[1] - ny))
    return "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in up + down[::-1]) + "Z"


def slats(vent, spec):
    if not spec:
        return ""
    n, turn = spec
    xs, ys = [p[0] * S for p in vent], [-p[1] * S for p in vent]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    reach = math.dist((min(xs), min(ys)), (max(xs), max(ys))) / 2
    t = math.radians(turn)
    high = abs((max(xs) - min(xs)) * math.sin(t)) + abs((max(ys) - min(ys)) * math.cos(t))
    step = high / (n + 0.4)
    out = []
    for i in range(n):
        y = cy - high / 2 + step * (i + 0.7)
        out.append(f'<rect x="{cx - reach:.1f}" y="{y - step * 0.2:.1f}" width="{2 * reach:.1f}" height="{step * 0.46:.1f}" fill="#303336"/><rect x="{cx - reach:.1f}" y="{y - step * 0.2:.1f}" width="{2 * reach:.1f}" height="1.5" fill="#83888d"/>')
    return f'<g transform="rotate({-turn} {cx:.1f} {cy:.1f})">{"".join(out)}</g>'


def glint(x, y, w, h, look):
    """The reflector and ribs seen through a lens."""
    dark, light = {"red": ("#5c030c", "#f2414a"), "amber": ("#a8560c", "#ffe0ae")}.get(look, ("#8a959b", "#ffffff"))
    out = []
    for k, wide, ink, o in ((0.02, 0.2, light, 0.75), (0.24, 0.07, dark, 0.7), (0.34, 0.16, light, 0.55), (0.55, 0.12, dark, 0.65), (0.7, 0.05, light, 0.9), (0.8, 0.14, dark, 0.4)):
        a = x + w * k
        out.append(f'<path d="M{a:.1f} {y:.1f}L{a + w * wide:.1f} {y:.1f}L{a + w * (wide + 0.16):.1f} {y + h:.1f}L{a + w * 0.16:.1f} {y + h:.1f}Z" fill="{ink}" opacity="{o if look != "clear" else o * 0.45:.2f}"/>')
    if look != "clear":
        for i in range(1, 7):
            out.append(f'<path d="M{x:.1f} {y + h * i / 7:.1f}l{w:.1f} {h * 0.05:.1f}" stroke="{dark}" stroke-width=".8" opacity=".5"/>')
    return f'<g class="s" filter="url(#b05)">{"".join(out)}</g>'


def bulb(x, y, r):
    return f'<g class="s"><circle cx="{x:.1f}" cy="{y:.1f}" r="{r * 1.15:.1f}" fill="#8b959b"/><circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="url(#bulb)"/><ellipse cx="{x - r * 0.3:.1f}" cy="{y - r * 0.4:.1f}" rx="{r * 0.3:.1f}" ry="{r * 0.18:.1f}" fill="#fff"/></g>'


def wheel(g, spec):
    """Tyre, rim, spokes and brake. What is between the spokes stays open."""
    c = px([spec["at"]])[0]
    R, look = spec["r"] * S, spec.get("look", "black")
    bead = R - spec.get("tyre", 3) * S
    style, n = spec.get("style", "straight"), spec.get("spokes", 5)
    wire = style == "wire"
    circle = lambda r: f"M{c[0] - r:.1f} {c[1]:.1f}a{r:.1f} {r:.1f} 0 1 0 {2 * r:.1f} 0a{r:.1f} {r:.1f} 0 1 0 {-2 * r:.1f} 0Z"
    lip = bead * (0.92 if wire else 0.86)

    hub = spec.get("hub", 1.7 if not wire else 1.5) * S
    pale = look in ("metal", "chrome", "silver", "gold", "white", "paint") or look.startswith("#")
    base, light, dark = (look_of(look)[0][1], look_of(look)[1], look_of(look)[2]) if pale else ("#1f2123", "#8a8f94", "#08090a")
    paint = 'class="p" ' if look == "paint" else ""
    if wire:
        flange = spec.get("drum", 2.6) * S * 0.86
        count = spec.get("spokes", 36)
        for i in range(count):
            # Spokes cross in pairs, and every other pair starts on the far flange.
            lead = 62 if i % 2 else -62
            a = 360 / count * i + 3
            p, q = polar(c, flange * (1 if i % 4 < 2 else 0.9), a + lead), polar(c, lip, a)
            m = (p[0] + (q[0] - p[0]) * 0.93, p[1] + (q[1] - p[1]) * 0.93)
            g.add(f'<path d="M{p[0]:.1f} {p[1]:.1f}L{q[0]:.1f} {q[1]:.1f}" stroke="#74797d" stroke-width="2.5"/><path class="s" d="M{p[0]:.1f} {p[1]:.1f}L{q[0]:.1f} {q[1]:.1f}" stroke="#eef0f1" stroke-width="1.3"/><path d="M{m[0]:.1f} {m[1]:.1f}L{q[0]:.1f} {q[1]:.1f}" stroke="#9a9ea2" stroke-width="3.6"/>')
    elif style == "solid":
        g.add(f'<path d="{circle(lip + 2)}" fill="{base}"/>')
    if not wire:
        lean, step = spec.get("lean", 0), 360 / n
        rays = []
        if style == "y":
            for i in range(n):
                a = i * step + 90
                fork = polar(c, lip * 0.52, a)
                rays += [(polar(c, hub * 0.8, a), fork, 0.2, 0.13)]
                rays += [(polar(c, lip * 0.46, a), polar(c, lip * 1.02, a + s * step * 0.23), 0.13, 0.1) for s in (-1, 1)]
        elif style == "twin":
            for i in range(n):
                a = i * step + 90
                rays += [(polar(c, hub * 0.9, a + s * 34), polar(c, lip * 1.02, a + s * step * 0.14 + lean), 0.13, 0.085) for s in (-1, 1)]
        else:
            # Leaning spokes leave the hub off its middle, as a wheel's do.
            wide = {"swirl": (0.12, 0.07), "blade": (0.26, 0.2)}.get(style, (0.2, 0.13))
            rays = [(polar(c, hub * 0.8, i * step + 90 - lean * 1.5), polar(c, lip * 1.02, i * step + 90 + lean * 0.35), *wide) for i in range(n)]
        # The more of them there are, the thinner each one is cast.
        thin = spec.get("thin", min(1, 8 / n))
        for p, q, wa, wb in rays:
            spoke(g, p, q, wa * lip * thin, wb * lip * thin, base, light, dark, paint, style == "swirl")

    # The rim goes over the ends of the spokes, and the tyre over the rim.
    g.add(f'<path {paint}d="{circle(bead + 2)}{circle(lip)}" fill="{base if pale else "#191b1d"}" fill-rule="evenodd"/>')
    for r, ink, wide, o in ((lip + 1, dark, 2.6, 0.9), (lip + 3.4, light, 1.5, 0.75), (lip + (bead - lip) * 0.5, dark, (bead - lip) * 0.34, 0.45), (bead - 5, light, 1.8, 0.8), (bead - 2.4, dark, 2.4, 0.8)):
        g.ring(c, r, ink, wide, o)
    g.add(f'<path class="s" d="{circle(bead)}{circle(lip)}" fill="url(#rimlight)" fill-rule="evenodd"/>')
    tyre(g, c, R, bead, circle, spec.get("block"))

    drum = spec.get("drum")
    if drum:
        d = drum * S
        g.disc(c, d, spec.get("drumLook", "metal"))
        g.ring(c, d * 0.93, "#6d7175", 1.4, 0.8)
        g.ring(c, d * 0.74, "#85898d", 1.6, 0.8)
        g.ring((c[0], c[1] + 1.6), d * 0.74, "#ffffff", 1.6, 0.8)
        for i in range(12 if wire else 6):
            g.disc(polar(c, d * 0.85, i * (30 if wire else 60) + 15), 2.1, "dark", 0.5)
    if spec.get("disc"):
        brake(g, c, spec["disc"] * S, hub, spec.get("slots"))
    if not drum:
        g.disc(c, hub * 1.25, "dark" if not pale else look)
        g.ring(c, hub * 1.02, "#0b0c0d", 1.6, 0.8)
    g.disc(c, hub * (0.62 if not drum else 0.5), spec.get("cap", "metal"))
    g.ring(c, hub * 0.42, "#7b7f83", 1.1, 0.7)


def spoke(g, p, q, wa, wb, base, light, dark, paint, bent=False):
    """One spoke, waisted in the middle and spread where it meets the rim."""
    dx, dy = q[0] - p[0], q[1] - p[1]
    long = math.hypot(dx, dy) or 1
    ux, uy = dx / long, dy / long
    nx, ny = -uy, ux
    bow = long * 0.12 if bent else 0
    side = lambda t, half: (p[0] + dx * t + nx * (half + bow * math.sin(math.pi * t)), p[1] + dy * t + ny * (half + bow * math.sin(math.pi * t)))
    marks = ((0, wa * 0.62), (0.3, wa * 0.45), (0.78, wb * 0.5), (0.92, wb * 0.72), (1, wb * 1.5))
    d = curve([side(t, k) for t, k in marks] + [side(t, -k) for t, k in marks[::-1]], True, 0.3)
    g.add(f'<path {paint}d="{d}" fill="{base}"/><path class="s" d="{d}" fill="none" stroke="{dark}" stroke-width="1.6"/>')
    s = -1 if ny > 0 or (abs(ny) < 0.05 and nx > 0) else 1
    lit = curve([side(t, s * k * 0.62) for t, k in marks[:4]], False)
    shaded = curve([side(t, -s * k * 0.55) for t, k in marks[:4]], False)
    g.add(f'<g class="s" fill="none"><path d="{shaded}" stroke="{dark}" stroke-width="{wb * 0.45:.1f}" opacity=".5"/><path d="{lit}" stroke="{light}" stroke-width="1.8" opacity=".75"/></g>')


def tyre(g, c, R, bead, circle, block):
    """Rubber with a tread edge, a shoulder and a sidewall, lit from above."""
    wall = R - (R - bead) * 0.5
    g.add(f'<path d="{circle(R)}{circle(bead)}" fill="#232527" fill-rule="evenodd"/><path class="s" d="{circle(wall)}{circle(bead)}" fill="#2f3235" fill-rule="evenodd"/>')
    g.add(f'<path class="s" d="{circle(R)}{circle(bead)}" fill="url(#tyrelight)" fill-rule="evenodd"/>')
    for r, ink, wide, o in ((wall, "#0c0d0e", 2.4, 0.8), (wall - 2.2, "#5a5e62", 1.3, 0.6), (bead + 1.4, "#090a0a", 3.4, 0.95), (bead + 5.6, "#4c5053", 1.2, 0.6), (R - 2.5, "#0b0c0d", 5, 0.7)):
        g.ring(c, r, ink, wide, o)
    n = 44 if block else 34
    cuts, lights = "", ""
    for i in range(n):
        a = 360 / n * i
        # Grooves point forward at the top and back at the bottom, as the wheel turns.
        if block:
            p, q, r = polar(c, R - 1, a), polar(c, R - 9, a + 1.4), polar(c, wall + 1, a + (0.4 if i % 2 else 3.2))
        else:
            p, q, r = polar(c, R - 1.5, a), polar(c, R - (R - wall) * 0.55, a + 4.2), polar(c, wall + (4 if i % 2 else 1.5), a + 6.2)
        part = f"M{p[0]:.1f} {p[1]:.1f}Q{q[0]:.1f} {q[1]:.1f} {r[0]:.1f} {r[1]:.1f}"
        cuts += part
    lights = f'<path d="{cuts}" stroke="#5d6165" stroke-width="1" opacity=".4" transform="translate(1.3 1.3)"/>'
    g.add(f'<g class="s" fill="none" stroke-linecap="round">{lights}<path d="{cuts}" stroke="#070808" stroke-width="{2.2 if block else 1.7}" opacity=".85"/></g>')
    g.ring(c, R - 0.8, "#0a0b0b", 1.6, 1)


def brake(g, c, r, hub, slots):
    """A drilled disc. The holes are cut through it, so the spokes show behind."""
    inner = r * 0.62
    circle = lambda x, y, k: f"M{x - k:.1f} {y:.1f}a{k:.1f} {k:.1f} 0 1 0 {2 * k:.1f} 0a{k:.1f} {k:.1f} 0 1 0 {-2 * k:.1f} 0Z"
    # The carrier: arms from the hub out to the ring, each with its rivet.
    arms = 6
    for i in range(arms):
        a = i * 360 / arms + 12
        p, q = polar(c, hub, a - 22), polar(c, inner * 1.06, a)
        g.tube(p, q, hub * 0.7, hub * 0.42, "black")
    d = circle(*c[:2], r) + circle(*c[:2], inner)
    small = max(1.7, r * 0.034)
    rows = ((0.94, 0), (0.85, 5), (0.76, 10)) if not slots else ((0.93, 0), (0.85, 6))
    for i in range(18 if r > 45 else 14):
        for k, off in rows:
            d += circle(*polar(c, r * k, i * 360 / (18 if r > 45 else 14) + off), small)
    if slots:
        g.ring(c, r * 0.72, "#b9bcbf", 0.1)
        for i in range(9):
            p, q = polar(c, r * 0.72, i * 40), polar(c, r * 0.72, i * 40 + 17)
            nx, ny = (p[0] - c[0]) / (r * 0.72) * r * 0.035, (p[1] - c[1]) / (r * 0.72) * r * 0.035
            mx, my = (q[0] - c[0]) / (r * 0.72) * r * 0.035, (q[1] - c[1]) / (r * 0.72) * r * 0.035
            d += f"M{p[0] + nx:.1f} {p[1] + ny:.1f}L{q[0] + mx:.1f} {q[1] + my:.1f}L{q[0] - mx:.1f} {q[1] - my:.1f}L{p[0] - nx:.1f} {p[1] - ny:.1f}Z"
    g.add(f'<path d="{d}" fill="url(#brake)" fill-rule="evenodd" stroke="#4e5256" stroke-width=".9"/>')
    g.ring(c, r - 1.4, "#ffffff", 1.1, 0.7)
    g.ring(c, inner + 1.4, "#ffffff", 1.1, 0.6)
    for i in range(arms):
        g.bolt(polar(c, inner * 1.07, i * 360 / arms + 12), max(3, r * 0.058))


def engine(g, spec):
    """Crankcase, its round cover and one or more cylinders."""
    c, R = px([spec["at"]])[0], spec["r"] * S
    look = spec.get("look", "metal")
    for b in spec.get("barrels", []):
        cylinder(g, b, look)
    usual = [(-1.25, 0.85), (-0.7, 1.25), (0.3, 1.32), (1.1, 1.0), (1.75, 0.5), (1.85, -0.35), (1.3, -0.95), (0.3, -1.22), (-0.9, -1.15), (-1.35, -0.4)]
    case = px(spec["case"]) if "case" in spec else [(c[0] + x * R, c[1] - y * R) for x, y in usual]
    mx, my = sum(p[0] for p in case) / len(case), sum(p[1] for p in case) / len(case)
    d = crisp(case, 9)
    toward = lambda p, k: (p[0] + (mx - p[0]) * k, p[1] + (my - p[1]) * k)
    ink = "#4d5155" if look != "dark" else "#0c0d0e"
    lit = "#ffffff" if look != "dark" else "#7b8085"
    # The seam where the cover is bolted on, and the ribs cast into it.
    seam = crisp([toward(p, 0.13) for p in case], 9)
    inside = f'<g class="s" fill="none"><path d="{seam}" stroke="{lit}" stroke-width="1.6" opacity=".75" transform="translate(0 1.6)"/><path d="{seam}" stroke="{ink}" stroke-width="1.6" opacity=".8"/>'
    for i in range(len(case)):
        p, q = toward(case[i], 0.16), toward(case[i], 0.46)
        inside += f'<path d="M{p[0]:.1f} {p[1]:.1f}L{q[0]:.1f} {q[1]:.1f}" stroke="{ink}" stroke-width="3.4" opacity=".35"/><path d="M{p[0]:.1f} {p[1] - 2:.1f}L{q[0]:.1f} {q[1] - 2:.1f}" stroke="{lit}" stroke-width="1.6" opacity=".6"/>'
    g.body(d, look, inside + "</g>")
    for p in case:
        q = toward(p, 0.045)
        g.disc(q, 6.2, look)
        g.bolt(q, 4.6)
    for x, y, r in [*spec.get("covers", []), (c[0] / S, -c[1] / S, spec["r"])]:
        big = r == spec["r"]
        p, r = (x * S, -y * S), r * S
        g.add(f'<circle class="s" cx="{p[0]:.1f}" cy="{p[1] + 2.5:.1f}" r="{r * 1.1:.1f}" fill="#000" opacity=".4" filter="url(#b1)"/>')
        g.disc(p, r * 1.06, look)
        g.ring(p, r * 0.98, ink, 1.5, 0.8)
        g.ring((p[0], p[1] + 1), r * 0.92, lit, 1.6, 0.7)
        g.add(f'<circle class="s" cx="{p[0]:.1f}" cy="{p[1]:.1f}" r="{r * 0.8:.1f}" fill="url(#{"cast" if look != "dark" else "castdark"})" stroke="{ink}" stroke-width="1.3"/>')
        g.ring((p[0], p[1] + 1.2), r * 0.78, lit, 1.2, 0.5)
        if not big:
            g.bolt(p, min(5, r * 0.4))
    if spec.get("filler", True):
        # The oil filler, standing on the back of the cover.
        x, y = polar(c, R * 1.28, 118)
        g.tube((x, y + 7), (x - 3, y - 8), 10, 11, look, 0.2)
        g.tube((x - 3, y - 8), (x - 4, y - 12), 13, 13, "dark", 0.3)


def cylinder(g, spec, look):
    """One cylinder, drawn upright and then turned to its angle."""
    x, y, turn, wide, long, fins = (*spec, 0)[:6]
    w, h = wide * S, long * S
    pale = look != "dark"
    ink, lit = ("#33373a", "#f1f3f4") if pale else ("#0e0f10", "#8a8f94")
    g.add(f'<g transform="translate({x * S:.1f} {-y * S:.1f}) rotate({90 - turn:.1f})">')
    rect = lambda x0, y0, x1, y1, r=3: crisp([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], r)
    top = -h * 0.62
    if fins:
        g.add(f'<path d="{rect(-w * 0.4, 8, w * 0.4, -h * 0.9)}" fill="{ink}"/>')
        step = (h * 0.86) / fins
        for i in range(fins):
            y0 = -step * (i + 0.4)
            k = 0.5 if i < fins * 0.65 else 0.46
            g.add(f'<path d="{rect(-w * k, y0, w * k, y0 - step * 0.5, 1.6)}" {g.fill("#8f9397" if pale else "dark")}/><path class="s" d="M{-w * k + 2:.1f} {y0 - step * 0.42:.1f}H{w * k - 2:.1f}" stroke="{lit}" stroke-width="1.1" opacity=".8"/><path class="s" d="M{-w * k:.1f} {y0 + 0.4:.1f}H{w * k:.1f}" stroke="#08090a" stroke-width="1.4"/>')
        for k in (-0.2, 0.2):
            g.add(f'<path class="s" d="M{w * k:.1f} 0V{-h * 0.86:.1f}" stroke="{ink}" stroke-width="3" opacity=".6"/>')
    else:
        g.body(rect(-w * 0.44, 10, w * 0.44, top), look)
        for k in (-0.24, 0.02, 0.28):
            g.tube((w * k, 6), (w * k, top), w * 0.09, w * 0.09, look)
        g.body(rect(-w * 0.52, top + h * 0.05, w * 0.52, top - h * 0.06), look, deep=0.4)
        g.body(rect(-w * 0.48, top - h * 0.06, w * 0.48, -h * 0.86), look, deep=0.6)
    # The head cover, with a bolt at each side.
    g.body(crisp([(-w * 0.46, -h * 0.84), (-w * 0.36, -h), (w * 0.36, -h), (w * 0.46, -h * 0.84)], 5), look, deep=0.5)
    for k in (-0.38, 0.38):
        g.bolt((w * k, -h * 0.86), 4.6)
    if not fins:
        g.bolt((-w * 0.42, top), 4.4)
        g.bolt((w * 0.42, top), 4.4)
    g.add("</g>")


def boxer(g, spec):
    """The end of a flat cylinder: fins behind, and a ribbed head cover bolted over them."""
    x, y = px([spec["at"]])[0]
    w, h = (v * S / 2 for v in spec["size"])
    look = spec.get("look", "metal")
    ink, lit = ("#4d5155", "#ffffff") if look != "dark" else ("#0c0d0e", "#8a8f94")
    q = lambda pts: [(a * w, b * h) for a, b in pts]
    g.add(f'<g transform="translate({x:.1f} {y:.1f}) rotate({-spec.get("turn", 0)})">')
    for i in range(7):
        k = -0.9 + i * 0.3
        half = w * (1.1 - 0.16 * abs(k))
        g.body(crisp([(-half, k * h - h * 0.07), (half, k * h - h * 0.07), (half, k * h + h * 0.07), (-half, k * h + h * 0.07)], 3), "dark", deep=0.3)
    outline = q([(-0.98, 0.1), (-0.86, -0.5), (-0.46, -0.94), (0.42, -1), (0.84, -0.62), (1, 0.06), (0.84, 0.66), (0.4, 0.96), (-0.5, 0.92), (-0.88, 0.58)])
    g.body(crisp(outline, 14), look)
    g.body(crisp([(a * 0.8, b * 0.78) for a, b in outline], 12), look, deep=0.7)
    # The raised middle of the cover, with a rib either side of it.
    g.body(crisp(q([(-0.6, 0.12), (-0.34, -0.42), (0.36, -0.48), (0.64, 0), (0.36, 0.34), (-0.4, 0.4)]), 9), "dark", deep=0.7)
    for k in (-0.58, 0.54):
        a, b = q([(-0.5, k), (0.5, k)])
        g.add(f'<g class="s"><path d="M{a[0]:.1f} {a[1]:.1f}L{b[0]:.1f} {b[1]:.1f}" stroke="{ink}" stroke-width="5" stroke-linecap="round" opacity=".6"/><path d="M{a[0]:.1f} {a[1] - 2:.1f}L{b[0]:.1f} {b[1] - 2:.1f}" stroke="{lit}" stroke-width="1.6" stroke-linecap="round" opacity=".7"/></g>')
    for p in q([(-0.78, -0.38), (0.72, -0.5), (0.76, 0.5), (-0.74, 0.52)]):
        g.bolt(p, 5)
    g.add("</g>")


def exhaust(g, spec):
    """The pipe from the engine, the silencer and its heat shield."""
    if "pipe" in spec:
        g.rod(px(spec["pipe"]), spec.get("wide", 1.6) * S, spec.get("pipeLook", "black"))
    if "can" not in spec:
        return
    a, b = px(spec["can"])
    wa, wb = (w * S for w in spec["width"])
    look = spec.get("look", "black")
    long = math.dist(a, b)
    ux, uy = (b[0] - a[0]) / long, (b[1] - a[1]) / long
    nx, ny = uy, -ux
    if ny > 0:
        nx, ny = -nx, -ny
    # A place on the can: t along it from the rear, k across it with 1 at the top.
    at = lambda t, k: (a[0] + ux * long * t + nx * k * (wa + (wb - wa) * t) / 2, a[1] + uy * long * t + ny * k * (wa + (wb - wa) * t) / 2)
    tip = spec.get("tipLong", 1.6) * S / long
    outline = [at(0, 0.55), at(tip * 0.4, 0.95), at(0.5, 1.02), at(0.94, 1), at(1, 0.8), at(1, -0.8), at(0.94, -1), at(0.5, -1.02), at(tip * 0.4, -0.95), at(0, -0.55)]
    d = crisp(outline, 7)
    clip = g.clip(d)
    g.add(f'<path d="{d}" {g.across(a, b, max(wa, wb) / 2, look)}/><g class="s" clip-path="url(#{clip})">')
    dark = f'fill="none" stroke="#08090a" stroke-width="{wa * 0.3:.1f}" opacity=".6" filter="url(#b4)"'
    p, q = at(0, -0.95), at(1, -0.95)
    g.add(f'<path d="M{p[0]:.1f} {p[1]:.1f}L{q[0]:.1f} {q[1]:.1f}" {dark}/></g>')
    # The end cap: a separate piece, with a seam where it joins.
    cap = spec.get("tip", "black")
    end = [at(0, 0.5), at(tip * 0.35, 0.96), at(tip, 1.04), at(tip * 1.12, 0), at(tip, -1.04), at(tip * 0.35, -0.96), at(0, -0.5)]
    e = crisp(end, 5)
    g.add(f'<path d="{e}" {g.across(a, b, wa / 2, cap)}/><path class="s" d="{e}" fill="none" stroke="#0a0b0c" stroke-width="1.4"/>')
    if "shield" in spec:
        t0, t1 = spec["shield"]
        lo, hi = spec.get("cover", [-0.35, 0.93])
        mid = (lo + hi) / 2
        plate = [at(t0, hi), at(t0 + (t1 - t0) * 0.8, hi), at(t1, mid + (hi - mid) * 0.1), at(t1 - 0.015, lo), at(t0 + (t1 - t0) * 0.55, lo), at(t0 + 0.05, lo)]
        s = crisp(plate, 6)
        half = (hi - lo) * max(wa, wb) / 4
        skin = spec.get("shieldLook", "metal")
        m0, m1 = at(t0, mid), at(t1, mid)
        g.add(f'<path class="s" d="{s}" fill="#000" opacity=".5" filter="url(#b1)" transform="translate(0 3)"/><path d="{s}" {g.across(m0, m1, half, skin)}/><path class="s" d="{s}" fill="none" stroke="#17191b" stroke-width="1.4"/>')
        if spec.get("slot", True):
            u = lambda f: t0 + (t1 - t0) * f
            slot = [at(u(0.36), mid + 0.2), at(u(0.68), mid + 0.16), at(u(0.7), mid - 0.14), at(u(0.38), mid - 0.12)]
            g.add(f'<path d="{crisp(slot, 5)}" {g.fill("dark")}/><path class="s" d="{crisp(slot, 5)}" fill="none" stroke="#3c4043" stroke-width="1.3"/><path class="s" d="{crisp(slot, 5)}" fill="none" stroke="#fff" stroke-width="1.2" opacity=".6" transform="translate(0 1.8)"/>')
        for f in (0.14, 0.82):
            g.bolt(at(t0 + (t1 - t0) * f, mid), 6.4)


def fork(g, spec):
    """One leg of a telescopic fork, down to the axle."""
    a, b = px([spec["top"], spec["foot"]])
    w = spec.get("width", 2.4) * S
    k = spec.get("split", 0.45)
    m = (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k)
    long = math.dist(a, b)
    ux, uy = (b[0] - a[0]) / long, (b[1] - a[1]) / long
    step = lambda p, d: (p[0] + ux * d, p[1] + uy * d)
    look, tube = spec.get("look", "black"), spec.get("tube", "chrome")
    if spec.get("usd"):
        g.tube(m, b, w * 0.72, w * 0.72, tube)
        g.tube(a, m, w, w, look)
        g.tube(step(m, -8), step(m, 3), w * 1.12, w * 1.12, look, 0.15)
        # The clamp that holds the axle.
        g.tube(step(b, -w * 1.7), step(b, w * 0.55), w * 1.0, w * 1.25, look, 0.25)
    else:
        g.tube(a, step(m, 4), w * 0.74, w * 0.74, tube)
        g.tube(m, step(b, w * 0.6), w, w * 1.05, look, 0.2)
        g.tube(step(m, -5), step(m, 8), w * 1.18, w * 1.14, spec.get("seal", "black"), 0.2)
    g.disc(b, w * 0.62, look)
    g.disc(b, w * 0.46, "metal")
    g.ring(b, w * 0.3, "#7b7f83", 1.1, 0.8)


def shock(g, spec):
    """A spring round its damper, with a cover over the top of it if it has one."""
    a, b = px([spec["top"], spec["foot"]])
    w, n = spec.get("width", 2.4) * S, spec.get("coils", 7)
    look = spec.get("look", "chrome")
    k = spec.get("can", 0.12)
    at = lambda t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
    long = math.dist(a, b)
    nx, ny = -(b[1] - a[1]) / long, (b[0] - a[0]) / long
    if nx < 0:
        nx, ny = -nx, -ny
    end = 0.72
    g.tube(at(0.05), at(end), w * 0.42, w * 0.42, "chrome")
    g.tube(at(end - 0.04), at(1), w * 0.72, w * 0.52, spec.get("body", "metal"), 0.12)
    for i in range(n):
        t = k + (end - k) * (i + 0.5) / n
        p, q = at(t - 0.012), at(t + 0.022)
        g.rod([(p[0] - nx * w / 2, p[1] - ny * w / 2), (q[0] + nx * w / 2, q[1] + ny * w / 2)], w * 0.15, look, False)
    g.tube(at(end - 0.02), at(end + 0.03), w * 1.12, w * 1.12, look, 0.3)
    g.tube(at(0.02), at(k), w * 0.94, w * 1.02, look, 0.16)
    for p in (a, b):
        g.disc(p, w * 0.36, "black")
        g.bolt(p, w * 0.3)


def bar(g, spec):
    points = px(spec["along"])
    look = spec.get("look", "black")
    g.rod(points, spec.get("wide", 1) * S, look, not spec.get("straight"))
    if "ball" in spec:
        g.disc(points[-1], spec["ball"] * S, look)


def arm(g, spec):
    """A straight member with rounded ends, bolted at one or both of them."""
    a, b = px([spec["from"], spec["to"]])
    wa, wb = (w * S for w in spec.get("width", [2.4, 2]))
    g.tube(a, b, wa, wb, spec.get("look", "black"), 0.3)
    for p, w, on in ((a, wa, "from"), (b, wb, "to")):
        if on in spec.get("bolts", ["from", "to"]):
            g.disc(p, w * 0.52, spec.get("look", "black"))
            g.bolt(p, w * 0.34)


def grip(g, spec):
    """The near end of the handlebar: grip, switches, brake lever and fluid box."""
    a, b = px([spec["from"], spec["to"]])
    w = spec.get("wide", 1.9) * S
    long = math.dist(a, b)
    ux, uy = (b[0] - a[0]) / long, (b[1] - a[1]) / long
    step = lambda p, d: (p[0] + ux * d, p[1] + uy * d)
    if "tank" in spec:
        x, y = px([spec["tank"]])[0]
        g.rod([(x, y + 8), (x - 2, y + 22), (b[0] + ux * w, b[1] + uy * w)], 6, "black")
        g.body(crisp([(x - 13, y - 9), (x + 14, y - 11), (x + 13, y + 11), (x - 11, y + 12)], 3), "black", deep=0.5)
        g.body(crisp([(x - 15, y - 13), (x + 16, y - 15), (x + 16, y - 8), (x - 15, y - 6)], 2), "black", deep=0.3)
    if "lever" in spec:
        p, q = px(spec["lever"])
        look = spec.get("leverLook", "metal")
        g.body(crisp([(p[0] - 11, p[1] - 9), (p[0] + 9, p[1] - 10), (p[0] + 11, p[1] + 6), (p[0] - 8, p[1] + 9)], 4), "black", deep=0.4)
        dx, dy = q[0] - p[0], q[1] - p[1]
        g.rod([p, (p[0] + dx * 0.35, p[1] + dy * 0.12), (p[0] + dx * 0.72, p[1] + dy * 0.4), q], 5.6, look)
        g.disc(q, 5.4, look)
        g.bolt(p, 4.6)
    # The switch housing is a fat drum round the bar, then a flange, then the grip.
    g.tube(step(b, -3), step(b, w * 0.95), w * 1.75, w * 1.6, "black", 0.22)
    g.add(f'<path class="s" d="M{b[0] + ux * w * 0.4 - uy * w * 0.8:.1f} {b[1] + uy * w * 0.4 + ux * w * 0.8:.1f}L{b[0] + ux * w * 0.4 + uy * w * 0.8:.1f} {b[1] + uy * w * 0.4 - ux * w * 0.8:.1f}" stroke="#08090a" stroke-width="1.6"/>')
    g.tube(step(b, -7), step(b, -1), w * 1.5, w * 1.55, "rubber", 0.3)
    g.tube(step(a, 4), step(b, -6), w, w * 1.08, "rubber", 0.1)
    for i in range(1, 9):
        # Ribs run at a slant, which is how a grip shows it is rubber.
        c = step(a, 6 + (long - 14) * i / 9)
        g.add(f'<path class="s" d="M{c[0] - uy * w * 0.42:.1f} {c[1] + ux * w * 0.42:.1f}L{c[0] + ux * 4 + uy * w * 0.42:.1f} {c[1] + uy * 4 - ux * w * 0.42:.1f}" stroke="#090a0a" stroke-width="1.5" opacity=".75"/>')
    g.tube(step(a, -3), step(a, 5), w * 1.06, w * 1.16, "black", 0.35)
    g.disc(step(a, -1), w * 0.44, "black")
    g.disc(step(a, -1), w * 0.17, "void")


def mirror(g, spec):
    """The back of a mirror on its stalk."""
    c, foot = px([spec["at"], spec["foot"]])
    size, turn = spec.get("size", 4.4) * S, spec.get("turn", 0)
    if spec.get("pointed"):
        pts = [(-0.52, -0.5), (0.02, -0.52), (0.4, -0.2), (0.56, 0.16), (0.32, 0.42), (-0.16, 0.5), (-0.42, 0.24)]
        ridge = [(-0.44, -0.42), (0.1, -0.06), (0.5, 0.2)]
    else:
        pts = [(-0.42, -0.36), (-0.1, -0.54), (0.24, -0.36), (0.5, 0.12), (0.38, 0.42), (-0.05, 0.5), (-0.38, 0.42), (-0.46, 0)]
        ridge = [(-0.3, -0.34), (0.14, -0.2), (0.36, 0.14)]
    t = math.radians(turn)
    place = lambda p: (c[0] + (p[0] * math.cos(t) - p[1] * math.sin(t)) * size, c[1] + (p[0] * math.sin(t) + p[1] * math.cos(t)) * size)
    grow = place((0.36, 0.34))
    lift = (foot[0] + (grow[0] - foot[0]) * 0.12, foot[1] + (grow[1] - foot[1]) * 0.55)
    g.rod([foot, lift, grow], spec.get("stalk", 0.75) * S, "black")
    g.tube((foot[0], foot[1] + 4), (foot[0], foot[1] - 12), 12, 9, "rubber", 0.2)
    line = [place(p) for p in ridge]
    inside = f'<g class="s" fill="none"><path d="{curve(line)}" stroke="#000" stroke-width="13" opacity=".45" filter="url(#b3)" transform="translate(-4 7)"/><path d="{curve(line)}" stroke="{g.fade(line[0], line[-1], "#b7bcc0", 0.7)}" stroke-width="2"/></g>'
    g.body(curve([place(p) for p in pts], True, 0.3), spec.get("look", "black"), inside, 0.025)


def peg(g, spec):
    """A folding footpeg: a rubber or metal tread on a pivot."""
    a, b = px([spec["at"], spec["to"]])
    look = spec.get("look", "rubber")
    w = spec.get("wide", 1.5) * S
    g.tube(a, b, w * 0.9, w, look, 0.3)
    long = math.dist(a, b)
    ux, uy = (b[0] - a[0]) / long, (b[1] - a[1]) / long
    for i in range(1, 7):
        x, y = a[0] + ux * long * i / 7, a[1] + uy * long * i / 7
        g.add(f'<path class="s" d="M{x - uy * w * 0.42:.1f} {y + ux * w * 0.42:.1f}L{x + uy * w * 0.42:.1f} {y - ux * w * 0.42:.1f}" stroke="#08090a" stroke-width="1.6" opacity=".7"/>')
    g.tube((a[0] - ux * 5, a[1] - uy * 5), (a[0] + ux * 5, a[1] + uy * 5), w * 1.1, w * 1.1, "metal", 0.2)
    g.bolt(a, w * 0.36)


def pedal(g, spec):
    """A bent lever for the foot: brake, gears or kick start."""
    points = px(spec["at"])
    look = spec.get("look", "metal")
    g.rod(points, spec.get("wide", 1.1) * S, look)
    g.disc(points[0], spec.get("wide", 1.1) * S * 0.95, look)
    g.bolt(points[0], spec.get("wide", 1.1) * S * 0.62)
    if "pad" in spec:
        x, y = px([spec["pad"]])[0]
        w = spec.get("padWide", 2.8) * S
        g.body(crisp([(x - w / 2, y - 6), (x + w / 2, y - 6), (x + w * 0.42, y + 6), (x - w * 0.42, y + 6)], 4), spec.get("padLook", look), deep=0.4)
        for i in range(-2, 3):
            g.add(f'<path class="s" d="M{x + i * w * 0.15:.1f} {y - 4.5:.1f}v8" stroke="#0b0c0d" stroke-width="1.5" opacity=".5"/>')


def chain(g, spec):
    """Two runs of links between a small sprocket and a large one."""
    a, b = px([spec["from"], spec["to"]])
    ra, rb = (r * S for r in spec.get("r", [1.6, 4]))
    g.add(f'<circle cx="{b[0]:.1f}" cy="{b[1]:.1f}" r="{rb - 2:.1f}" fill="none" stroke="#3a3d40" stroke-width="6"/>')
    for s in (-1, 1):
        d = f"M{a[0]:.1f} {a[1] + s * ra:.1f}L{b[0]:.1f} {b[1] + s * rb:.1f}"
        g.add(f'<path d="{d}" stroke="#17181a" stroke-width="7.5"/><path class="s" d="{d}" stroke="#6d7175" stroke-width="5" stroke-dasharray="6 3.4" stroke-linecap="round"/><path class="s" d="{d}" stroke="#0d0e0f" stroke-width="1.8" stroke-dasharray="1.8 7.6" stroke-dashoffset="-2"/>')


def caliper(g, spec):
    x, y = px([spec["at"]])[0]
    k = spec.get("size", 3.4) * S
    look = spec.get("look", "black")
    g.add(f'<g transform="translate({x:.1f} {y:.1f}) rotate({-spec.get("turn", 0)})">')
    q = lambda pts: [(a * k, b * k) for a, b in pts]
    g.body(crisp(q([(-0.36, -0.62), (0.2, -0.66), (0.46, -0.4), (0.44, 0.4), (0.2, 0.66), (-0.34, 0.6), (-0.52, 0.3), (-0.52, -0.3)]), 5), look, deep=0.6)
    for b in (-0.27, 0.27):
        g.disc((-0.04 * k, b * k), k * 0.24, look)
        g.ring((-0.04 * k, b * k), k * 0.17, look_of(look)[1], 1.2, 0.55)
    g.bolt((0.32 * k, -0.5 * k), k * 0.13)
    g.bolt((0.32 * k, 0.5 * k), k * 0.13)
    g.add("</g>")


def blinker(g, spec):
    """A bullet shaped indicator, its lens to the outside."""
    x, y = px([spec["at"]])[0]
    k = spec.get("size", 4) * S
    g.add(f'<g transform="translate({x:.1f} {y:.1f}) rotate({-spec.get("turn", 0)})">')
    body = curve([(-0.5 * k, 0, 1), (-0.2 * k, -0.24 * k), (0.2 * k, -0.27 * k), (0.48 * k, -0.08 * k), (0.48 * k, 0.08 * k), (0.2 * k, 0.27 * k), (-0.2 * k, 0.24 * k)], True)
    g.body(body, "black", deep=0.5)
    clip = g.clip(body)
    g.add(f'<g clip-path="url(#{clip})"><rect x="{0.08 * k:.1f}" y="{-k / 2:.1f}" width="{k / 2:.1f}" height="{k}" {g.fill(spec.get("look", "lens"))}/><g class="s"><rect x="{0.08 * k:.1f}" y="{-k / 2:.1f}" width="2" height="{k}" fill="#0c0d0e"/><ellipse cx="{0.28 * k:.1f}" cy="{0.02 * k:.1f}" rx="{0.1 * k:.1f}" ry="{0.12 * k:.1f}" fill="#ee9433" opacity=".7"/><ellipse cx="{0.24 * k:.1f}" cy="{-0.13 * k:.1f}" rx="{0.12 * k:.1f}" ry="{0.04 * k:.1f}" fill="#fff" opacity=".9"/></g></g></g>')


KINDS = {f.__name__: f for f in (shape, wheel, engine, boxer, exhaust, fork, shock, bar, arm, grip, mirror, peg, pedal, chain, caliper, blinker)}

DEFS = """
<filter id="b05" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation=".55"/></filter>
<filter id="b1" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="1.3"/></filter>
<filter id="b3" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="3"/></filter>
<filter id="b4" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="4.5"/></filter>
<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  2.6 0 0 0 -1.1"/><feComposite in2="SourceGraphic" operator="in"/></filter>
<filter id="close" x="-2%" y="-2%" width="104%" height="104%"><feGaussianBlur in="SourceAlpha" stdDeviation="5"/><feColorMatrix values="0 0 0 0 .06  0 0 0 0 .065  0 0 0 0 .07  0 0 0 20 -11"/></filter>
<linearGradient id="tyrelight" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8b9095" stop-opacity=".42"/><stop offset=".3" stop-color="#8b9095" stop-opacity=".08"/><stop offset=".55" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></linearGradient>
<linearGradient id="rimlight" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient>
<linearGradient id="brake" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e2e3e4"/><stop offset=".3" stop-color="#b9bcbe"/><stop offset=".5" stop-color="#dcdedf"/><stop offset=".72" stop-color="#a9acaf"/><stop offset="1" stop-color="#cfd1d3"/></linearGradient>
<linearGradient id="cast" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#d3d5d7"/><stop offset=".5" stop-color="#a9adb0"/><stop offset="1" stop-color="#7f8387"/></linearGradient>
<linearGradient id="castdark" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#55585c"/><stop offset=".5" stop-color="#36393c"/><stop offset="1" stop-color="#232527"/></linearGradient>
<radialGradient id="bulb"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#f1f5f6"/><stop offset=".62" stop-color="#a7b1b6"/><stop offset=".8" stop-color="#dfe5e8"/><stop offset="1" stop-color="#59646a"/></radialGradient>
<pattern id="honey" width="9" height="8" patternUnits="userSpaceOnUse"><path d="M0 4L2.2 0H6.8L9 4L6.8 8H2.2Z" fill="none" stroke="#45494d" stroke-width="1.2"/></pattern>
"""
# The paint map is the same drawing in two colours, without the shading.
MAP = """<style>[fill]:not([fill="none"]){fill:#000!important}[stroke]:not([stroke="none"]){stroke:#000!important}
.p[fill]:not([fill="none"]){fill:#fff!important}.ps[stroke]:not([stroke="none"]){stroke:#fff!important}.s{display:none}</style>"""


def ordered(bike):
    """The parts back to front, with late ones put where they ask to be."""
    parts = [(k, v) for k, v in bike.items() if isinstance(v, dict)]
    out = [p for p in parts if "after" not in p[1] and "before" not in p[1]]
    for name, spec in parts:
        for word, step in (("after", 1), ("before", 0)):
            if word in spec:
                names = [k for k, _ in out]
                out.insert(names.index(spec[word]) + step, (name, spec))
    return out


def draw(bike):
    g = Drawing()
    body = []
    for name, spec in ordered(bike):
        kind = spec.get("is", name if name in KINDS else "shape")
        try:
            start = len(g.out)
            KINDS[kind](g, spec)
            if kind not in ("wheel", "chain"):
                body += g.out[start:]
        except Exception as error:
            raise ValueError(f"part {name!r} ({kind}): {error!r}") from error
    # Panels never quite meet. What shows between them is dark, not the sky.
    g.out.insert(0, f'<g class="s" filter="url(#close)">{"".join(body)}</g>')
    return g


def main():
    from playwright.sync_api import sync_playwright

    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
        page = browser.new_page()
        for name in sys.argv[2:]:
            g = draw(read(name))
            # A margin of green all round, and the ground a little above the bottom.
            box = page.evaluate(
                """([defs, shapes]) => { document.body.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs><g id="all">${shapes}</g></svg>`
                const b = document.getElementById('all').getBBox(); return [b.x, b.y, b.width, b.height] }""",
                [DEFS + "".join(g.defs), "".join(g.out)],
            )
            x, y, w, h = math.floor(box[0]) - 40, math.floor(box[1]) - 40, math.ceil(box[2]) + 80, math.ceil(box[3]) + 80
            page.set_viewport_size({"width": 2 * w, "height": 2 * h})
            for ending, ground, extra in ((".png", GREEN, ""), (".paint.png", "#000000", MAP)):
                page.set_content(
                    f'<body style="margin:0">{extra}<svg xmlns="http://www.w3.org/2000/svg" style="display:block" width="{2 * w}" height="{2 * h}" viewBox="{x} {y} {w} {h}">'
                    f'<defs>{DEFS}{"".join(g.defs)}</defs><rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{ground}"/>{"".join(g.out)}</svg>'
                )
                page.screenshot(path=str(out / (Path(name).stem + ending)))
            print(Path(name).stem, f"{(w - 80) / S:.1f} long, {(h - 80) / S:.1f} high")


if __name__ == "__main__":
    main()
