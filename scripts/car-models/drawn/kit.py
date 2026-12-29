# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow", "playwright"]
# ///
"""Draws the four views of a car from a description of it, in code.

    uv run scripts/car-models/drawn/kit.py OUT DESCRIPTION.json...

Each description is `<look>.json` beside this file. `"like": "<other look>"` starts
from another car and changes only what is given, key by key. Lists are replaced whole.

Points are [x, y], in percent. In `side`, x runs from the tail (0) to the nose (100)
and y from the ground (0) to the roof (100). `front` and `rear` describe one half: x
runs from the middle (0) to the widest part of the body (100), and the other half is
its reflection. `outline`, `creases`, `doors`, `gaps`, `drl` and `glow` are curves
through their points. Everything else is straight edges with rounded corners. A third
value "c" makes a point a sharp corner, and a number is that corner's radius in pixels.

    size        [length, width without mirrors, height] in mm.   tyre  its radius in mm
    spare       tailgate wheel. at [across as in rear, height], positive to the right
                as seen from behind. r and deep in mm, cover "paint", "black" or
                "tyre" for a bare wheel. Draw and measure the body without it
    wing        at [x, y] of the blade centre as in side. span, chord (front to back)
                and posts (distance between them) in mm. black: true for unpainted
    flare       out from the doors and lip width in mm, square from 0 (round) to 1
                (flat top). black: true for plastic, "edge" for a plastic inner edge.
                bumper  the height up to which the bumpers are as wide as the flares.
                The width in size includes them. null takes away one that came by `like`
    open        a car with its roof down: rail, the height its cabin is cut off at, belt, a
                line along the tops of the doors, hood and dash, where the folded roof
                ends and the dashboard starts, seat [x, share of the half width], hoop
                its height. The outline still has the roof, which holds the windscreen
    bed         a pickup's load bed, [x of its tail end, x of the back of the cab]
    wrap        how far round the sides the front and rear glass curve, [2.6, 1] percent
    nose, tail  how square the car is from above, 0.5 round to 0.95 a box
    side.outline     from the foot of the rear bumper, over the roof, to the foot of the
                     front bumper. No underside and no wheel arches: they are added
    side.wheels      where the two hubs are.   sill  height of the bottom of the doors
    side.windows     the whole glass area.   panes  each window in it.   chromeWindows
    side.windscreen  [x of its top, x of its foot].   rearscreen  the same, or [null, null]
    side.doors       door gaps.   handles  their middles, [x, y], [x, y, "black"] or
                     [x, y, "chrome"].   mirror  the middle of its cap
    side.cladding    width in pixels of unpainted plastic over the arches and sill
    side.wheel       style: plain, split, y, blade or cover (steel). spokes. dark: true for black
                     alloys, two: true for black ones with bright faces. rim  its share of the tyre, 0.66
    ends.glass       half of the screen, from the top middle round to the bottom middle
    ends.gaps        bonnet or tailgate lines.   mirror  where its arm meets the door
    ends.foot        height of the bottom of the bumper
    ends.plate       height of the middle of the number plate, if the plainest spot is wrong
    panels      dark or bright parts. look: paint, black, bars, chromebars, mesh, honeycomb,
                slats, silver, chrome or a colour. frame: black or chrome. bars: lines
                across it. One that starts and ends at x 0 is a single piece across the car
    creases     folds in the metal, strong 0 to 1.   black  painted-black areas of the side
    front.lamp  at, dark, bulbs [x, y, radius], drl lines, amber.   lamps for more of them
    rear.lamp   at, dark, clear, amber, glow lines, round [x, y, radius] lamps.   stop [x, y, half width]   wiper

What shows in two views has to agree in both: a dark bumper reaches the same height at
the corner, and lamps start and end at the same heights.

An end view is laid on the car from straight ahead, so it is drawn out wherever the
body leans away. Keep the side outline upright as far up as the grille and lamps go, and
turn it into the bonnet above them. A lamp that goes round the corner reaches the
outline of the end view at every height it has in `side`, but its clear, amber and light
strips stop 5 short of it, or they are smeared along the side.
"""

import json
import math
import re
import sys
from pathlib import Path

GREEN = "#00B140"
SIDE_W, END_HALF = 980, 230


def crisp(points, radius=5):
    """Straight edges with their corners rounded off. A corner point stays sharp,
    and a number as its third value is its own radius."""
    n = len(points)
    d = ""
    for i, q in enumerate(points):
        a, b = points[i - 1], points[(i + 1) % n]
        r = radius if len(q) < 3 else (1 if q[2] == "c" else q[2])
        r1, r2 = min(r, math.dist(a[:2], q[:2]) * 0.48), min(r, math.dist(b[:2], q[:2]) * 0.48)
        t = lambda to, m: (q[0] + (to[0] - q[0]) * m / (math.dist(to[:2], q[:2]) or 1), q[1] + (to[1] - q[1]) * m / (math.dist(to[:2], q[:2]) or 1))
        u, v = t(a, r1), t(b, r2)
        d += f"{'M' if not i else 'L'}{u[0]:.1f} {u[1]:.1f}Q{q[0]:.1f} {q[1]:.1f} {v[0]:.1f} {v[1]:.1f}"
    return d + "Z"


def along(points, tension=0.34):
    """Places close together all the way along a curve."""
    numbers = [float(n) for n in re.findall(r"-?[\d.]+", curve(points, False, tension))]
    at, out = numbers[:2], []
    for i in range(2, len(numbers), 6):
        a, b, c, d, e, f = numbers[i : i + 6]
        for k in range(12):
            t = k / 12
            w = ((1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t**3)
            out.append((w[0] * at[0] + w[1] * a + w[2] * c + w[3] * e, w[0] * at[1] + w[1] * b + w[2] * d + w[3] * f))
        at = [e, f]
    return [*out, tuple(at)]


def curve(points, close=False, tension=0.34):
    """A line through every point, smooth except where a point is a corner."""
    p = [(x[0], x[1], len(x) > 2) for x in points]
    n = len(p)
    d = f"M{p[0][0]:.1f} {p[0][1]:.1f}"
    for i in range(n if close else n - 1):
        a, b = p[i], p[(i + 1) % n]
        before = p[(i - 1) % n] if close or i > 0 else a
        after = p[(i + 2) % n] if close or i + 2 < n else b
        gap = math.dist(a[:2], b[:2])

        def pull(at, u, v, corner, sign):
            if corner:
                return at[0], at[1]
            dx, dy = v[0] - u[0], v[1] - u[1]
            size = math.hypot(dx, dy) or 1
            return at[0] + sign * dx / size * gap * tension, at[1] + sign * dy / size * gap * tension

        c1 = pull(a, before, b, a[2] or (i == 0 and not close), 1)
        c2 = pull(b, a, after, b[2] or (i == n - 2 and not close), -1)
        d += f"C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {b[0]:.1f} {b[1]:.1f}"
    return d + ("Z" if close else "")


class Paint:
    """Set while drawing the map of what is paint, for the builder to go by."""

    only = False


class View:
    """One elevation: turns percentages into pixels and collects its shapes."""

    count = 0

    def __init__(self, x, y, sx, sy, mirror=False):
        self.x, self.y, self.sx, self.sy, self.mirror = x, y, sx, sy, mirror
        self.out = []
        View.count += 1
        self.id = f"v{View.count}"
        self.n = 0

    def at(self, points):
        return [(self.x + p[0] * self.sx, self.y - p[1] * self.sy, *p[2:]) for p in points]

    def path(self, points, close=True):
        return curve(self.at(points), close)

    def shape(self, points, radius=5):
        return crisp(self.at(points), radius)

    def add(self, text):
        self.out.append(text)

    def both(self, text):
        """An end view is drawn as one half and its reflection."""
        self.out.append(text)
        if self.mirror:
            self.out.append(f'<g transform="translate({2 * self.x:.1f} 0) scale(-1 1)">{text}</g>')

    def clip(self, d):
        self.n += 1
        name = f"{self.id}c{self.n}"
        self.out.append(f'<clipPath id="{name}"><path d="{d}"/></clipPath>')
        return name


DEFS = """
<linearGradient id="paint" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#f4f5f6"/><stop offset="1" stop-color="#e3e5e8"/></linearGradient>
<linearGradient id="plan" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6e8ea"/><stop offset=".2" stop-color="#fafafa"/><stop offset=".8" stop-color="#fafafa"/><stop offset="1" stop-color="#e6e8ea"/></linearGradient>
<linearGradient id="glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#23282c"/><stop offset=".5" stop-color="#343b40"/><stop offset="1" stop-color="#262b2f"/></linearGradient>
<linearGradient id="black" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b2d30"/><stop offset="1" stop-color="#17181a"/></linearGradient>
<linearGradient id="silver" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f2f4f5"/><stop offset=".5" stop-color="#c3c7cb"/><stop offset="1" stop-color="#9ea3a8"/></linearGradient>
<linearGradient id="chrome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9ecee"/><stop offset=".45" stop-color="#8f959b"/><stop offset=".55" stop-color="#5b6066"/><stop offset="1" stop-color="#d5d9dc"/></linearGradient>
<linearGradient id="gunmetal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7b8187"/><stop offset=".5" stop-color="#565b61"/><stop offset="1" stop-color="#3a3e43"/></linearGradient>
<linearGradient id="smoked" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7b858d"/><stop offset=".3" stop-color="#4a535a"/><stop offset="1" stop-color="#262b30"/></linearGradient>
<linearGradient id="lens" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a4acb2"/><stop offset=".45" stop-color="#e2e7ea"/><stop offset="1" stop-color="#9aa3a9"/></linearGradient>
<linearGradient id="red" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d5202b"/><stop offset=".5" stop-color="#a80f1b"/><stop offset="1" stop-color="#c41824"/></linearGradient>
<radialGradient id="tyre"><stop offset=".62" stop-color="#1a1b1d"/><stop offset=".9" stop-color="#2c2e31"/><stop offset="1" stop-color="#121314"/></radialGradient>
<radialGradient id="bulb"><stop offset="0" stop-color="#ffffff"/><stop offset=".35" stop-color="#dfe5ea"/><stop offset=".7" stop-color="#5d666e"/><stop offset="1" stop-color="#20262b"/></radialGradient>
<radialGradient id="reflector"><stop offset="0" stop-color="#ffffff"/><stop offset=".3" stop-color="#f4f7f8"/><stop offset=".62" stop-color="#b9c1c7"/><stop offset=".85" stop-color="#e4e9ec"/><stop offset="1" stop-color="#8b949a"/></radialGradient>
<filter id="soft" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
<filter id="soft2" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="1.6"/></filter>
<pattern id="honeycomb" width="12" height="10" patternUnits="userSpaceOnUse"><rect width="12" height="10" fill="#141517"/><path d="M0 5L3 0H9L12 5L9 10H3Z" fill="none" stroke="#3b3e42" stroke-width="1.5"/></pattern>
<pattern id="mesh" width="9" height="9" patternUnits="userSpaceOnUse"><rect width="9" height="9" fill="#141517"/><path d="M0 0L9 9M9 0L0 9" stroke="#3a3d41" stroke-width="1.4"/></pattern>
<pattern id="bars" width="40" height="10" patternUnits="userSpaceOnUse"><rect width="40" height="10" fill="#131416"/><rect width="40" height="3.6" fill="#34373b"/></pattern>
<pattern id="chromebars" width="40" height="13" patternUnits="userSpaceOnUse"><rect width="40" height="13" fill="#131416"/><rect width="40" height="4.6" fill="url(#chrome)"/></pattern>
<pattern id="slats" width="11" height="40" patternUnits="userSpaceOnUse"><rect width="11" height="40" fill="#131416"/><rect width="4.4" height="40" fill="#b9bec3"/></pattern>
"""


def wheel(v, cx, cy, r, style, spokes, dark=False):
    rim = r * v.get("rim", 0.66) if isinstance(v, dict) else r * 0.66
    # Black alloys still catch the light. Two-tone ones are cut bright on their faces.
    two = v.get("two") if isinstance(v, dict) else False
    metal = "url(#gunmetal)" if dark or two else "url(#silver)"
    edge = "#1a1c1e" if dark or two else "#7d8287"
    g = [f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r:.1f}" fill="url(#tyre)"/>']
    for k in (0.74, 0.86, 0.95):
        g.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r * k:.1f}" fill="none" stroke="#0e0f10" stroke-width="1" opacity=".55"/>')
    g.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{rim:.1f}" fill="#17191b"/>')
    g.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{rim * 0.62:.1f}" fill="#4a4f54"/><circle cx="{cx:.1f}" cy="{cy:.1f}" r="{rim * 0.5:.1f}" fill="#2a2d30"/>')

    def ray(angle, a0, w0, a1, w1, fill=metal):
        ca, sa = math.cos(angle), math.sin(angle)
        pts = [(a0, -w0), (a1, -w1), (a1, w1), (a0, w0)]
        d = " ".join(f"{cx + a * ca - b * sa:.1f},{cy + a * sa + b * ca:.1f}" for a, b in pts)
        g.append(f'<polygon points="{d}" fill="{fill}" stroke="{edge}" stroke-width=".7"/>')
        if two and fill == metal:
            pts = [(a0, -w0 * 0.55), (a1, -w1 * 0.62), (a1, w1 * 0.62), (a0, w0 * 0.55)]
            d = " ".join(f"{cx + a * ca - b * sa:.1f},{cy + a * sa + b * ca:.1f}" for a, b in pts)
            g.append(f'<polygon points="{d}" fill="url(#silver)"/>')

    step = 2 * math.pi / spokes
    for i in range(spokes):
        a = i * step - math.pi / 2
        if style == "split":
            for s in (-1, 1):
                ray(a + s * step * 0.16, rim * 0.16, rim * 0.05, rim * 0.97, rim * 0.055)
        elif style == "y":
            ray(a, rim * 0.1, rim * 0.1, rim * 0.6, rim * 0.07)
            for s in (-1, 1):
                ray(a + s * step * 0.13, rim * 0.5, rim * 0.05, rim * 0.97, rim * 0.05)
        elif style == "blade":
            ray(a, rim * 0.12, rim * 0.05, rim * 0.97, rim * 0.17)
            ray(a + step * 0.09, rim * 0.3, rim * 0.01, rim * 0.95, rim * 0.05, "#2d3033")
        elif style == "cover":
            ray(a, rim * 0.3, rim * 0.12, rim * 0.93, rim * 0.2)
        else:
            ray(a, rim * 0.12, rim * 0.085, rim * 0.97, rim * 0.12)
    g.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{rim * 0.965:.1f}" fill="none" stroke="{metal}" stroke-width="{rim * 0.07:.1f}"/>')
    g.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{rim * 0.2:.1f}" fill="{metal}" stroke="{edge}" stroke-width=".7"/>')
    for i in range(5):
        a = i * 2 * math.pi / 5 + 0.6
        g.append(f'<circle cx="{cx + rim * 0.29 * math.cos(a):.1f}" cy="{cy + rim * 0.29 * math.sin(a):.1f}" r="{rim * 0.035:.1f}" fill="#26282b"/>')
    return "".join(g)


def crease(v, clip, d, strong=1.0):
    """A fold in the metal: light along its top, shade under it."""
    if Paint.only:
        return ""
    return (
        f'<g clip-path="url(#{clip})"><path d="{d}" fill="none" stroke="#8d949b" stroke-width="11" opacity="{0.36 * strong:.2f}" filter="url(#soft)" transform="translate(0 7)"/>'
        f'<path d="{d}" fill="none" stroke="#ffffff" stroke-width="3" opacity="{0.9 * strong:.2f}" filter="url(#soft2)" transform="translate(0 -2)"/></g>'
    )


def gap():
    """The line between two panels. It is paint in shadow, so the paint map has none."""
    ink = "none" if Paint.only else "#54595f"
    return f'fill="none" stroke="{ink}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"'


def bounds(points):
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    return min(xs), min(ys), max(xs), max(ys)


def headlamp(v, spec, side=False):
    pts = spec["at"]
    d = v.shape(pts, spec.get("round", 7))
    clip = v.clip(d)
    px = v.at(pts)
    x0, y0, x1, y1 = bounds(px)
    w, h = x1 - x0, y1 - y0
    g = [f'<path d="{d}" fill="url(#{"smoked" if spec.get("dark") else "lens"})"/><g clip-path="url(#{clip})">']
    if not side or spec.get("bulbs"):
        for b in spec.get("bulbs", []):
            bx, by, br = v.x + b[0] * v.sx, v.y - b[1] * v.sy, b[2] * abs(v.sy)
            # Behind clear glass a lamp is a bright bowl. In a dark one it is a projector in a silver collar.
            ring, wide, bowl = ("#14181b", 1.2, "bulb") if spec.get("dark") else ("#717a81", 1.1, "reflector")
            if spec.get("dark"):
                g.append(f'<circle cx="{bx:.1f}" cy="{by:.1f}" r="{br * 1.5:.1f}" fill="#aab3ba"/>')
            g.append(f'<circle cx="{bx:.1f}" cy="{by:.1f}" r="{br * wide:.1f}" fill="{ring}"/><circle cx="{bx:.1f}" cy="{by:.1f}" r="{br:.1f}" fill="url(#{bowl})"/>')
    for cell in range(spec.get("ribs", 0)):
        x = x0 + w * (cell + 1) / (spec["ribs"] + 1)
        g.append(f'<path d="M{x:.1f} {y0:.1f}l{-h * 0.18:.1f} {h:.1f}" stroke="#4c5359" stroke-width="1.6" opacity=".7"/>')
    for strip in spec.get("drl", []):
        g.append(f'<path d="{v.path(strip, False)}" fill="none" stroke="#ffffff" stroke-width="{spec.get("drlWidth", 3.4)}" stroke-linecap="round" stroke-linejoin="round"/>')
    if spec.get("amber"):
        g.append(f'<path d="{v.shape(spec["amber"], 3)}" fill="#d98a3a" opacity=".85"/>')
    if spec.get("dark"):
        # The bright edge of the reflector, just inside the black rim: without it the lamp is a hole in the car.
        g.append(f'<path d="{d}" fill="none" stroke="#9aa4ab" stroke-width="7.5"/>')
    g.append(f'<path d="{d}" fill="none" stroke="#14171a" stroke-width="3.6"/></g><path d="{d}" fill="none" stroke="#33383d" stroke-width="1.2"/>')
    return "".join(g)


def taillamp(v, spec):
    d = v.shape(spec["at"], 7)
    clip = v.clip(d)
    g = [f'<path d="{d}" fill="{"#2a1013" if spec.get("dark") else "url(#red)"}"/><g clip-path="url(#{clip})">']
    for part in spec.get("clear", []):
        g.append(f'<path d="{v.shape(part, 3)}" fill="#c6cbcf" stroke="#7a2a30" stroke-width="1.4"/>')
    for part in spec.get("smoke") or []:
        g.append(f'<path d="{v.shape(part, 3)}" fill="#6d5a5e" stroke="#3a1a1e" stroke-width="1.4"/>')
    for part in spec.get("amber") or []:
        g.append(f'<path d="{v.shape(part, 3)}" fill="#e08a2a" stroke="#5e1016" stroke-width="2"/>')
    for x, y, r in spec.get("round", []) if isinstance(spec.get("round"), list) else []:
        at = f'cx="{v.x + x * v.sx:.1f}" cy="{v.y - y * v.sy:.1f}"'
        g.append(f'<circle {at} r="{r * v.sy:.1f}" fill="#d92632" stroke="#4b0a10" stroke-width="3"/><circle {at} r="{r * v.sy * 0.45:.1f}" fill="#ff6a6e"/>')
    for strip in spec.get("glow", []):
        g.append(f'<path d="{v.path(strip, False)}" fill="none" stroke="#ff5a60" stroke-width="{spec.get("glowWidth", 5)}" stroke-linecap="round" stroke-linejoin="round"/>')
    g.append(f'<path d="{d}" fill="none" stroke="#4b0a10" stroke-width="5" opacity=".8"/></g>')
    return "".join(g)


def panel(v, spec):
    """A grille, an intake, a strip of cladding: anything dark with a pattern in it."""
    d = v.shape(spec["at"], spec.get("round", 6))
    look = spec.get("look", "black")
    fill = look if look.startswith("#") else f"url(#{look})"
    g = f'<path d="{d}" fill="{fill}"/>'
    frame = spec.get("frame")
    if frame:
        g += f'<path d="{d}" fill="none" stroke="{"url(#chrome)" if frame in ("chrome", "silver") else "#101113"}" stroke-width="{spec.get("frameWidth", 4)}" stroke-linejoin="round"/>'
    for bar in spec.get("bars", []):
        # A gradient has nothing to run across on a line that is dead straight up or level.
        if len({p[0] for p in bar}) == 1 or len({p[1] for p in bar}) == 1:
            bar = [*bar[:-1], [bar[-1][0] + 0.06, bar[-1][1] + 0.06, *bar[-1][2:]]]
        g += f'<path d="{v.path(bar, False)}" fill="none" stroke="#33373b" stroke-width="{spec.get("barWidth", 5)}"/><path d="{v.path(bar, False)}" fill="none" stroke="url(#silver)" stroke-width="{spec.get("barWidth", 5) - 2}"/>' if spec.get("shiny") else f'<path d="{v.path(bar, False)}" fill="none" stroke="#3c4045" stroke-width="{spec.get("barWidth", 5)}"/>'
    return g


def mirror_end(v, at, black):
    x, y = v.x + at[0] * v.sx, v.y - at[1] * v.sy
    cap = "#202326" if black else "url(#paint)"
    return (
        f'<path d="M{x - 22:.0f} {y + 26:.0f}L{x + 10:.0f} {y + 12:.0f}L{x + 40:.0f} {y + 18:.0f}L{x + 34:.0f} {y + 26:.0f}L{x + 6:.0f} {y + 26:.0f}L{x - 20:.0f} {y + 44:.0f}Z" fill="#1c1e20"/>'
        f'<path d="M{x + 4:.0f} {y - 14:.0f}Q{x + 4:.0f} {y - 22:.0f} {x + 16:.0f} {y - 22:.0f}L{x + 44:.0f} {y - 20:.0f}Q{x + 54:.0f} {y - 18:.0f} {x + 53:.0f} {y - 6:.0f}L{x + 51:.0f} {y + 9:.0f}Q{x + 49:.0f} {y + 17:.0f} {x + 38:.0f} {y + 17:.0f}L{x + 10:.0f} {y + 12:.0f}Q{x + 3:.0f} {y + 9:.0f} {x + 4:.0f} {y:.0f}Z" fill="{cap}" stroke="#8b9095" stroke-width="1"/>'
    )


def seats(v, y0, y1, front=True, opened=False):
    """The headrests behind a windscreen, and the mirror hung in it. An open car has
    real seats, which would show beside painted ones."""
    out = []
    foot, top = v.y - y0 * v.sy, v.y - (y0 + (y1 - y0) * 0.62) * v.sy
    x, w = v.x + 36 * v.sx, 10.5 * v.sx
    if not opened:
        out.append(f'<path d="M{x - w * 1.35:.0f} {foot:.0f}Q{x - w * 1.3:.0f} {top + 20:.0f} {x - w * 0.8:.0f} {top + 15:.0f}L{x - w * 0.72:.0f} {top + 6:.0f}Q{x - w * 0.6:.0f} {top:.0f} {x:.0f} {top:.0f}Q{x + w * 0.6:.0f} {top:.0f} {x + w * 0.72:.0f} {top + 6:.0f}L{x + w * 0.8:.0f} {top + 15:.0f}Q{x + w * 1.3:.0f} {top + 20:.0f} {x + w * 1.35:.0f} {foot:.0f}Z" fill="#1f2427"/>')
    x, y = v.x, v.y - y1 * v.sy
    out.append(f'<rect x="{x - 24:.0f}" y="{y + 6:.0f}" width="48" height="15" rx="5" fill="#14171a"/>' if front else "")
    return "".join(out)


def reach(points, y, side):
    """How far a closed shape goes to one side at a height, or None above and below it."""
    found = []
    for a, b in zip(points, [*points[1:], points[0]]):
        if min(a[1], b[1]) <= y <= max(a[1], b[1]):
            t = (y - a[1]) / (b[1] - a[1]) if b[1] != a[1] else 0
            found.append(a[0] + (b[0] - a[0]) * t)
    return (max(found) if side > 0 else min(found)) if found else None


def glazing(car):
    """Where glass meets pillar and pillar meets side window, for the front and the
    rear: `back` from the outline, `post` the pillar after it, both in percent of the
    length, and `out`, how much of the half width at that height is glass."""
    s = car["side"]
    found = {
        "size": car["size"],
        "mirror": [s["mirror"][0] / 100, 1 - s["mirror"][1] / 100],
        "plates": [car["front"].get("plate"), car["rear"].get("plate")],
        **{k: car[k] for k in ("open", "spare", "wing", "flare") if car.get(k)},
        "blackMirror": bool(s.get("blackMirror") or car["front"].get("blackMirror")),
    }
    # How high the side windows reach all along the car, with the seal round them.
    panes = along(s["windows"])
    tops = [height_at([*panes, panes[0]], x) for x in range(101)]
    found["windows"] = [0 if top is None else round(top + 0.6, 2) for top in tops]
    line = along([[p[0], p[1], *p[2:]] for p in s["outline"]])
    if spare := car.get("spare"):
        gate = reach(line, spare["at"][1], -1)
        found["overhang"] = round(spare["deep"] - gate * car["size"][0] / 100)
    if wing := car.get("wing"):
        found["deck"] = height_at(line, wing["at"][0])
    for name, x, sign in (("front", s["windscreen"], 1), ("rear", s["rearscreen"], -1)):
        glass, body = car[name]["glass"], [[p[0], p[1]] for p in along(car[name]["outline"])]
        foot, top = min(p[1] for p in glass), max(p[1] for p in glass)
        # Its lower edge curves in to the middle, but the pillar beside it goes straight on.
        broad = max(glass, key=lambda p: p[0])[1]
        if x[0] is None:
            continue
        deep = car.get("wrap", [2.6, 1.0])[0 if sign > 0 else 1]
        rows = []
        for i in range(41):
            y = foot + (99 - foot) * i / 40
            edge = reach(line, y, sign)
            window = reach(s["windows"], y, sign)
            wide = reach([*body, [0, body[-1][1]]], y, 1)
            clear = reach([*glass, [0, foot]], min(max(y, broad), top - 1.5), 1)
            if edge is None or not wide or clear is None:
                continue
            back = deep * min(1, 0.55 + 0.045 * (y - foot))
            if window is not None:
                # The glass leaves room for a pillar before the side window, and the
                # bright trim round that is not the colour of the pillar.
                room = (edge - window) * sign - (0.5 if s.get("chromeWindows") else 0.2)
                back = min(back, max(0.5, room * 0.6))
                gap = room - back
            else:
                gap = 3
            rows.append([round(y, 2), round(back, 3), round(max(0.35, min(gap * 0.9, 3)), 3), round(min(clear / wide, 0.97), 4)])
        found[name] = {"foot": foot, "top": top, "rows": rows}
    return found


def draw_side(s, L, H, tyre, screens):
    scale = SIDE_W / L
    v = View(22, 0, SIDE_W / 100, H * scale / 100)
    v.y = 40 + H * scale
    r = tyre * scale
    ground = v.y
    top = s["outline"]
    rear, front = s["wheels"]
    sill = s.get("sill", 13)
    arch = r * s.get("arch", 1.1)
    rx, fx = v.x + rear * v.sx, v.x + front * v.sx
    sy = v.y - sill * v.sy
    drop = lambda cx: math.sqrt(max(arch**2 - (sy - (ground - r)) ** 2, 1))
    body = curve(v.at(top))
    # A sill over the axles cuts less than half a circle.
    most = int(sy > ground - r)
    bottom = f"L{fx + drop(fx):.1f} {sy:.1f}A{arch:.1f} {arch:.1f} 0 {most} 0 {fx - drop(fx):.1f} {sy:.1f}L{rx + drop(rx):.1f} {sy:.1f}A{arch:.1f} {arch:.1f} 0 {most} 0 {rx - drop(rx):.1f} {sy:.1f}Z"
    d = body + bottom
    # The dark inside of the arches and under the car, then the body over it.
    for cx in (rx, fx):
        v.add(f'<path d="M{cx - drop(cx) - 1:.1f} {sy:.1f}A{arch + 1:.1f} {arch + 1:.1f} 0 {most} 1 {cx + drop(cx) + 1:.1f} {sy:.1f}Z" fill="#111214"/>')
    v.add(f'<rect x="{rx:.0f}" y="{sy - 6:.0f}" width="{fx - rx:.0f}" height="12" fill="#17181a"/>')
    # Its edge is drawn only along the top, or it shows as a line of paint in black arches.
    v.add(f'<path d="{d}" fill="url(#paint)"/><path d="{body}" fill="none" stroke="#a9aeb2" stroke-width="1"/>')
    clip = v.clip(d)
    for c in s.get("creases", []):
        v.add(crease(v, clip, v.path(c["at"], False), c.get("strong", 1)))
    for c in s.get("black", []):
        v.add(f'<g clip-path="url(#{clip})"><path d="{v.path(c)}" fill="url(#black)"/></g>')
    if s.get("cladding"):
        w = s["cladding"]
        v.add(f'<g clip-path="url(#{clip})" fill="none" stroke="#2a2c2f"><circle cx="{rx:.1f}" cy="{ground - r:.1f}" r="{arch + w / 2:.1f}" stroke-width="{w}"/><circle cx="{fx:.1f}" cy="{ground - r:.1f}" r="{arch + w / 2:.1f}" stroke-width="{w}"/><path d="M{rx:.0f} {sy - w / 2:.1f}H{fx:.0f}" stroke-width="{w}"/></g>')
    dense = along(top)
    for name, sign in (("front", 1), ("rear", -1)):
        # Its foot is left to the end view: a tip here would show below the glass.
        rows = [q for q in screens.get(name, {}).get("rows", []) if screens[name]["foot"] + 2.5 <= q[0] <= screens[name]["top"] + 1]
        if len(rows) < 3:
            continue
        ring = [[reach(dense, q[0], sign) + sign, q[0]] for q in rows]
        ring += [[reach(dense, q[0], sign) - sign * q[1], q[0]] for q in rows[::-1]]
        points = " ".join(f"{x:.1f},{y:.1f}" for x, y in v.at(ring))
        v.add(f'<g clip-path="url(#{clip})"><polygon points="{points}" fill="#24292d"/></g>')
    for part in s.get("screens", []):
        v.add(f'<path d="{v.shape(part, 4)}" fill="#24292d"/>')
    dlo = v.path(s["windows"]) if s.get("curvedWindows") else v.shape(s["windows"], 9)
    v.add(f'<path d="{dlo}" fill="#17191b" stroke="{"url(#silver)" if s.get("chromeWindows") else "#17191b"}" stroke-width="{3 if s.get("chromeWindows") else 2}" stroke-linejoin="round"/>')
    for pane in s["panes"]:
        v.add(f'<path d="{v.shape(pane, 8)}" fill="url(#glass)" stroke="#0a0b0c" stroke-width="1.5"/>')
    # Not up onto the edge of the roof, which would spread them over it.
    crown = v.y - (max(p[1] for p in s["windows"]) - 0.5) * v.sy
    v.add(f'<clipPath id="{v.id}doors"><rect x="0" y="{crown:.1f}" width="1100" height="900"/></clipPath>')
    for line in s.get("doors", []):
        v.add(f'<path d="{v.path(line, False)}" clip-path="url(#{v.id}doors)" {gap()}/>')
    for hx, hy, *look in s.get("handles", []):
        x, y = v.x + hx * v.sx, v.y - hy * v.sy
        if look:
            if look[0] == "chrome":
                v.add(f'<rect x="{x - 28:.1f}" y="{y - 4:.1f}" width="56" height="8" rx="4" fill="url(#silver)" stroke="#70767c" stroke-width="1"/>')
            else:
                v.add(f'<rect x="{x - 28:.1f}" y="{y - 7:.1f}" width="56" height="14" rx="4" fill="#1d1f21"/>')
            continue
        v.add(f'<ellipse cx="{x:.1f}" cy="{y + 1:.1f}" rx="24" ry="8.5" fill="#cdd1d4"/><rect x="{x - 33:.1f}" y="{y - 5:.1f}" width="66" height="10" rx="5" fill="#fbfbfa" stroke="#8f959a" stroke-width="1.1"/>')
    for p in s.get("panels", []):
        v.add(f'<g clip-path="url(#{clip})">{panel(v, p)}</g>')
    if s.get("lamp"):
        v.add(f'<g clip-path="url(#{clip})">{headlamp(v, s["lamp"], True)}</g>')
    if s.get("tail"):
        v.add(f'<g clip-path="url(#{clip})">{taillamp(v, s["tail"])}</g>')
    style = s.get("wheel", {})
    for cx in (rx, fx):
        v.add(wheel(style, cx, ground - r, r, style.get("style", "plain"), style.get("spokes", 5), style.get("dark")))
    return v, v.y


def draw_end(s, W, H, cx, top, rear=False, tyre=300, opened=False):
    scale = END_HALF * 2 / W
    v = View(cx, top + H * scale, END_HALF / 100, H * scale / 100, True)
    ground = v.y
    foot = s.get("foot", 11)
    half = [*s["outline"], [s["outline"][-1][0] - 4, foot, "c"], [0, foot, "c"]]
    full = [*half, *[[-p[0], *p[1:]] for p in half[-2:0:-1]]]
    # Tyres behind the bumper.
    v.both(f'<rect x="{v.x + 73 * v.sx:.0f}" y="{ground - 30 * v.sy:.0f}" width="{25 * v.sx:.0f}" height="{30 * v.sy:.0f}" rx="9" fill="#1b1c1e"/>' + "".join(f'<path d="M{v.x + q * v.sx:.0f} {ground - 13 * v.sy:.0f}V{ground - 3:.0f}" stroke="#303236" stroke-width="2"/>' for q in (79, 84, 89, 94)))
    v.add(f'<rect x="{v.x - 76 * v.sx:.0f}" y="{ground - (foot + 4) * v.sy:.0f}" width="{152 * v.sx:.0f}" height="{(foot - 2) * v.sy * 0.8:.0f}" fill="#141517"/>')
    d = v.path(full)
    v.both(mirror_end(v, s["mirror"], s.get("blackMirror") or rear))
    v.add(f'<path d="{d}" fill="url(#paint)" stroke="#a9aeb2" stroke-width="1"/>')
    clip = v.clip(d)
    for c in s.get("creases", []):
        v.both(crease(v, clip, v.path(c["at"], False), c.get("strong", 1)))

    def whole(points):
        """The half and its reflection, from the middle round to the middle."""
        middle = [i for i, p in enumerate(points) if abs(p[0]) < 0.01]
        if middle and (middle[0] != 0 or (len(middle) > 1 and middle[-1] != len(points) - 1)):
            start = next((i for i in middle if (i + 1) % len(points) not in middle), middle[0])
            points = [*points[start:], *points[:start]]
        return [*points, *[[-p[0], *p[1:]] for p in points[::-1] if p[0] > 0.01]]

    for p in s.get("panels", []):
        # A panel that starts in the middle is one piece across the car.
        middle = min(abs(q[0]) for q in p["at"]) < 0.01
        if middle:
            bars = []
            for b in p.get("bars", []):
                b = b[::-1] if b[-1][0] < b[0][0] else b
                across = [[-q[0], *q[1:]] for q in b[::-1] if q[0] > 0.01]
                # A level bar runs across the car. Any other is one of a pair.
                level = max(q[1] for q in b) - min(q[1] for q in b) < 2 and b[-1][0] - b[0][0] > 5
                bars += [[*across, *b]] if b[0][0] < 0.01 or level else [b, across]
            v.add(f'<g clip-path="url(#{clip})">{panel(v, {**p, "at": whole(p["at"]), "bars": bars})}</g>')
        else:
            v.both(f'<g clip-path="url(#{clip})">{panel(v, p)}</g>')
    glass = whole(s["glass"])
    g = v.shape(glass, s.get("glassRound", 14))
    v.add(f'<path d="{g}" fill="#15171a" stroke="#15171a" stroke-width="5" stroke-linejoin="round"/><path d="{g}" fill="url(#glass)"/>')
    inside = v.clip(g)
    ys = [p[1] for p in s["glass"]]
    v.both(f'<g clip-path="url(#{inside})" opacity=".75">{seats(v, min(ys), max(ys), not rear, opened)}</g>')
    for line in s.get("gaps", []):
        middle = abs(line[0][0]) < 0.01 or abs(line[-1][0]) < 0.01
        v.both(f'<path d="{v.path(line, False)}" {gap()}/>')
    if s.get("lamp"):
        v.both(taillamp(v, s["lamp"]) if rear else headlamp(v, s["lamp"]))
    for lamp in s.get("lamps", []):
        v.both(taillamp(v, lamp) if rear else headlamp(v, lamp))
    foot_y = v.y - min(ys) * v.sy
    if not rear:
        v.add(f'<path d="M{v.x - 60 * v.sx:.0f} {foot_y - 3:.0f}Q{v.x - 20 * v.sx:.0f} {foot_y - 12:.0f} {v.x + 4:.0f} {foot_y - 4:.0f}M{v.x - 2:.0f} {foot_y - 3:.0f}Q{v.x + 40 * v.sx:.0f} {foot_y - 12:.0f} {v.x + 74 * v.sx:.0f} {foot_y - 3:.0f}" fill="none" stroke="#0c0d0e" stroke-width="3.5" stroke-linecap="round"/>')
    elif s.get("wiper", True):
        v.add(f'<path d="M{v.x + 18 * v.sx:.0f} {foot_y + 2:.0f}L{v.x + 13 * v.sx:.0f} {foot_y - 10:.0f}L{v.x - 36 * v.sx:.0f} {foot_y - 7:.0f}" fill="none" stroke="#0b0c0d" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>')
    if s.get("stop"):
        x, y, w = s["stop"]
        # Any higher and it lies on the roof.
        y = min(y, max(ys) + 1)
        v.add(f'<rect x="{v.x - w * v.sx:.0f}" y="{v.y - y * v.sy - 4:.0f}" width="{2 * w * v.sx:.0f}" height="8" rx="3" fill="#8f1019" stroke="#3b080c"/>')
    return v


def wide_at(end, height):
    """How far out an end's outline is at a height, at its widest from there up."""
    line = end["outline"]
    wide = max((p[0] for p in line if p[1] >= height), default=96)
    for a, b in zip(line, line[1:]):
        if a[1] >= height > b[1]:
            wide = max(wide, a[0] + (b[0] - a[0]) * (a[1] - height) / (a[1] - b[1]))
    return wide


def plan_of(car):
    """The overhead view follows from the other two."""
    s, front = car["side"], car["front"]
    nose, tail = car.get("nose", 0.62), car.get("tail", 0.8)
    (wt, wb), (rt, rb) = s["windscreen"], s["rearscreen"]
    glass = front["glass"]
    top_half, foot_half = max(p[0] for p in glass if p[1] > 85), max(p[0] for p in glass)
    shoulder = 100 * car.get("shoulder", 0.965)
    line = [
        [0.4, 0], [1.2, 100 * tail * 0.72], [4, 100 * tail], [10, shoulder - 3], [20, shoulder],
        [50, 100], [78, shoulder], [89, shoulder - 5], [95.5, 100 * nose + 10], [98.6, 100 * nose - 12], [100, 0],
    ]
    xs = [p[0] for p in s["windows"]]
    first, last = min(xs), max(xs)
    roof = top_half + 3
    # The side glass reaches no further out than the body is wide at its foot, or its
    # colour lands on the shoulders below it.
    sill = wide_at(front, min(p[1] for p in s["windows"]))
    back = wide_at(front, min(p[1] for p in s["windows"] if p[0] < first + 12))
    plan = {
        "outline": line,
        "windows": [[first + 1, min(shoulder - 14, back - 5)], [first + 8, min(shoulder - 6, back)], [40, min(96, sill)], [last - 8, min(shoulder - 6, sill)], [last, min(shoulder - 8, sill - 2)], [wt + 1, min(roof + 4, sill - 7)], [40, min(roof + 7, sill - 5)], [first + 8, min(roof + 5, back - 6)]],
        "screen": [[wt + 1.5, 0], [wt + 1, top_half * 0.6], [wt, top_half], [wb - 4, foot_half - 1], [wb - 0.5, foot_half - 7], [wb + 0.8, foot_half * 0.5], [wb + 1.4, 0]],
        "creases": [[[wb + 6, 40], [96, 34]]],
        "gaps": [[[wb + 1, foot_half + 3], [90, shoulder - 12], [95, 100 * nose], [98, 20], [98.4, 0]]],
    }
    if "bed" in car:
        tail_end, cab = car["bed"]
        half = shoulder - 13
        plan["panels"] = [[[tail_end, 0, "c"], [tail_end, half, "c"], [cab, half, "c"], [cab, 0, "c"]]]
        plan["ribs"] = [[tail_end + 1, half * k / 5, cab - 1] for k in range(5)]
    elif rt is not None:
        plan["rearScreen"] = [[rt, 0], [rt, top_half * 0.7], [rt - 0.4, top_half - 1], [rb + 1.5, foot_half - 6], [rb + 0.2, foot_half * 0.6], [rb - 0.4, 0]]
    lamp, tail_lamp = s.get("lamp"), s.get("tail")
    if lamp:
        back = min(p[0] for p in lamp["at"])
        inner = min(p[0] for p in front["lamp"]["at"]) if front.get("lamp") else 60
        plan["lamp"] = [[back, 97], [back + 3, 99], [101, 101], [101, max(inner, 30)], [97.4, max(inner, 40)], [95.5, 80]]
    # With no boot, what overhead shows above the glass is all roof, to the last corner.
    boot = rb is not None and rb > 7 or "bed" in car
    if tail_lamp and boot:
        ahead = max(p[0] for p in tail_lamp["at"])
        inner = min(min(p[0] for p in l["at"]) for l in [car["rear"].get("lamp"), *car["rear"].get("lamps", [])] if l) if car["rear"].get("lamp") or car["rear"].get("lamps") else 60
        plan["tail"] = [[ahead, 99], [-1, 101], [-1, max(inner, 45)], [1.6, max(inner, 48)], [2.6, 86], [ahead, 93]]
    plan = {**plan, **car.get("top", {})}
    if plan.get("roof") and not boot and min(p[0] for p in plan["roof"]) < 14:
        back = min(p[0] for p in plan["roof"])
        plan["panels"] = [*plan.get("panels", []), [[-1, 0, "c"], [-1, 101, "c"], [back + 1, 101, "c"], [back + 1, 0, "c"]]]
    return plan


def draw_top(car, L, W, top):
    plan = plan_of(car)
    scale = SIDE_W / L
    v = View(22, top + W * scale / 2, SIDE_W / 100, W * scale / 200, False)
    line = plan["outline"]
    full = [*line, *[[p[0], -p[1], *p[2:]] for p in line[::-1] if p[1] > 0.01]]
    d = v.path(full, True)
    v.add(f'<path d="{d}" fill="url(#plan)" stroke="#a9aeb2" stroke-width="1"/>')
    clip = v.clip(d)
    flip = lambda pts, k: [[p[0], p[1] * k, *p[2:]] for p in pts]
    for k in (1, -1):
        for lamp, make in ((plan.get("lamp"), "url(#lens)"), (plan.get("tail"), "url(#red)")):
            if lamp:
                v.add(f'<g clip-path="url(#{clip})"><path d="{v.shape(flip(lamp, k), 7)}" fill="{make}" stroke="#1d2023" stroke-width="3"/></g>')
        v.add(f'<g clip-path="url(#{clip})"><path d="{v.shape(flip(plan["windows"], k), 6)}" fill="#1d2124"/></g>')
        for c in plan.get("creases", []):
            v.add(crease(v, clip, v.path(flip(c, k), False), 0.8))
        for c in plan.get("gaps", []):
            v.add(f'<path d="{v.path(flip(c, k), False)}" {gap()}/>')
    if plan.get("roof"):
        v.add(f'<path d="{v.path([*plan["roof"], *flip(plan["roof"], -1)[::-1]])}" fill="#1b1d20"/>')
    for key in [k for k in ("screen", "rearScreen") if plan.get(k)]:
        pts = [*plan[key], *[q for q in flip(plan[key], -1)[::-1] if q[1] < -0.01]]
        v.add(f'<path d="{v.shape(pts, 12)}" fill="url(#glass)" stroke="#101113" stroke-width="5" stroke-linejoin="round"/>')
    for p in plan.get("panels", []):
        v.add(f'<g clip-path="url(#{clip})"><path d="{v.path([*p, *flip(p, -1)[::-1]])}" fill="#1b1d20"/></g>')
    for x0, y0, x1 in plan.get("ribs", []):
        for k in (1, -1):
            v.add(f'<path d="{v.path([[x0, y0 * k], [x1, y0 * k]], False)}" fill="none" stroke="#33363a" stroke-width="4"/>')
    return v, top + W * scale


def sheet(car):
    L, W, H = car["size"]
    tyre = car.get("tyre", 310)
    side, y = draw_side(car["side"], L, H, tyre, glazing(car))
    ends = y + 46
    front = draw_end(car["front"], W, H, 256, ends, False, tyre, "open" in car)
    rear = draw_end(car["rear"], W, H, 788, ends, True, tyre, "open" in car)
    y = ends + H * END_HALF * 2 / W + 46
    plan, y = draw_top(car, L, W, y)
    height = round(y + 40)
    shapes = "".join("".join(v.out) for v in (side, front, rear, plan))
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="2088" height="{2 * height}" viewBox="0 0 1044 {height}"><defs>{DEFS}</defs><rect width="1044" height="{height}" fill="{GREEN}"/>{shapes}</svg>', height


def merge(base, change):
    if isinstance(base, dict) and isinstance(change, dict):
        return {**base, **{k: merge(base.get(k), v) for k, v in change.items()}}
    return change


def height_at(line, x):
    """How tall a side view's outline is at a place along it."""
    tall = [
        a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])
        for a, b in zip(line, line[1:])
        if a[0] != b[0] and min(a[0], b[0]) <= x <= max(a[0], b[0])
    ]
    return max(tall, default=None)


def seat_glass(car):
    """Lifts front and rear glass that hangs lower than the body it stands on.

    The side view says where a windscreen ends. If the end view draws it lower, its
    foot lands on the bonnet or the boot, however little lower it is.
    """
    line = along([[p[0], p[1], *p[2:]] for p in car["side"]["outline"]])
    for end, key, ahead in (("front", "windscreen", 3), ("rear", "rearscreen", -3)):
        foot = (car["side"].get(key) or [None, None])[1]
        glass = (car.get(end) or {}).get("glass")
        if foot is None or not glass:
            continue
        body, beyond = height_at(line, foot), height_at(line, foot + ahead)
        # On an upright tail or a flat nose there is no such shelf below the glass.
        if body is None or beyond is None or body - beyond > 4:
            continue
        # A bonnet may still rise a little on its way forward.
        body = max(body, height_at(line, foot + ahead / 3) or 0, beyond)
        low, high = min(p[1] for p in glass if p[0] < 20), max(p[1] for p in glass)
        if 0.3 < body - low < 12 and high - body > 8:
            k = (high - body) / (high - low)
            glass = [[p[0], high - (high - p[1]) * k, *p[2:]] for p in glass]
            car = {**car, end: {**car[end], "glass": glass}}
    return car


def join_lamps(car):
    """Carries a lamp that stops just short of the corner of the car out to it.

    The end views reach almost to the corner and the side view goes on from there, so
    a lamp drawn in both shows a strip of paint between its halves otherwise.
    """
    for end, key in (("front", "lamp"), ("rear", "tail")):
        beside, view = car["side"].get(key), car[end]
        if not beside:
            continue
        low, high = min(p[1] for p in beside["at"]), max(p[1] for p in beside["at"])
        body = [[p[0], p[1]] for p in along(view["outline"])]
        body.append([0, body[-1][1]])

        def out(lamp):
            tip = max(lamp["at"], key=lambda p: p[0])
            # One that ends well inside the corner, like a round one, is meant to.
            if (reach(body, tip[1], 1) or 0) - tip[0] > 7:
                return lamp
            at = []
            for p in lamp["at"]:
                edge = reach(body, p[1], 1) or 0
                outer = p[0] > reach(lamp["at"], p[1], 1) - 0.5
                short = low - 2 < p[1] < high + 2 and 1.5 < edge - p[0] < 6
                at.append([round(edge + 1, 2), *p[1:]] if outer and short else p)
            return {**lamp, "at": at}

        view = {**view, "lamps": [out(lamp) for lamp in view.get("lamps") or []]}
        if view.get("lamp"):
            view["lamp"] = out(view["lamp"])
        car = {**car, end: view}
    return car


def stand_nose(car):
    """Brings the nose forward under a grille that would otherwise lie on the bonnet.

    The front view is laid on the car from straight ahead, so whatever it has above the
    place where the nose turns into the bonnet is drawn out along the bonnet.
    """
    L, _, H = car["size"]
    line, foot = car["side"]["outline"], car["side"]["windscreen"][1]
    lamps = [p[1] for lamp in [car["front"].get("lamp"), *(car["front"].get("lamps") or [])] if lamp for p in lamp["at"]]
    limit = min((height_at(along(line), foot) or 0) - 4, max(lamps, default=60) + 4)
    # The grille and whatever else is dark over the middle, but not a bonnet or a roof.
    grilles = [[q[1] for q in p["at"]] for p in car["front"].get("panels", []) if min(abs(q[0]) for q in p["at"]) < 25]
    grille = max((ys for ys in grilles if 35 < max(ys) < limit), key=max, default=None)
    if grille is None:
        return car
    # A bumper may stand well ahead of the grille, so it is not what to go by.
    top, low = max(grille), min(*grille, max(grille) - 10)
    # Leaning back this much for each percent of height is upright enough.
    lean = 0.6 * H / L
    dense = along(line)
    nose = [p for p in dense if p[0] > foot and low <= p[1] < top]
    ahead, at = max((p[0] + lean * p[1], p[1]) for p in nose)
    short = ahead - lean * top - reach(dense, top, 1)
    if short < 1:
        return car
    # Any further and it would be another car.
    corner = [reach(dense, top, 1) + min(short, 4), top]
    # From the grille the bonnet runs straight to where it is as high already.
    bonnet = [p for p in line if foot < p[0] < corner[0] and p[1] > top]
    if not bonnet:
        return car
    meets = max(bonnet, key=lambda p: (p[1] - top) / (corner[0] - p[0]))
    turn = line.index(meets) + 1
    outline = [*line[:turn], [round(corner[0], 2), top], *[p for p in line[turn:] if p[1] <= at]]
    return {**car, "side": {**car["side"], "outline": outline}}


def read(path):
    """A description as it is to be drawn."""
    car = described(path)
    return join_lamps(stand_nose(seat_glass(car))) if "outline" in car.get("side", {}) else car


def described(path, below=()):
    """A description, on top of the one it says it is `like`."""
    path = Path(path)
    if path.stem in below:
        raise ValueError(f"{path.stem} is `like` itself, by way of {below[-1]}")
    car = json.loads(path.read_text())
    if "like" not in car:
        return car
    return merge(described(path.with_name(car.pop("like") + ".json"), (*below, path.stem)), car)


def paint_map(car):
    """The same sheet, white where it is painted body and black everywhere else."""
    Paint.only = True
    svg, height = sheet(car)
    Paint.only = False
    defs, shapes = svg.split("</defs>", 1)
    for colour in ("#fbfbfa", "#cdd1d4", "#a9aeb2", "#8f959a"):
        shapes = shapes.replace(colour, "PAINT")
    shapes = re.sub(r"#[0-9a-fA-F]{6}", "#000000", shapes)
    shapes = re.sub(r'(fill|stroke)="url\(#(paint|plan)\)"', r'\1="PAINT"', shapes)
    shapes = re.sub(r'(fill|stroke)="url\(#\w+\)"', r'\1="#000000"', shapes)
    return defs + "</defs>" + shapes.replace("PAINT", "#ffffff"), height


def main():
    from playwright.sync_api import sync_playwright

    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
        page = browser.new_page()
        for name in sys.argv[2:]:
            car = read(name)
            for ending, (svg, height) in ((".png", sheet(car)), (".paint.png", paint_map(car))):
                page.set_viewport_size({"width": 2088, "height": 2 * height})
                page.set_content(f'<body style="margin:0">{svg}</body>')
                page.screenshot(path=str(out / (Path(name).stem + ending)))
            (out / (Path(name).stem + ".json")).write_text(json.dumps(glazing(car)))
            print(Path(name).stem, height)


if __name__ == "__main__":
    main()
