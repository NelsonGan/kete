"""Builds a motorcycle that turns all the way round from its description.

`drawn/bike.py` draws the side of it, part by part. Here every part is drawn on its own
into one picture, and each becomes a solid with a width: tyres are round, the fork has two
legs, the handlebar and mirrors reach out to both sides, the exhaust is on the right. Seen
from the side the solids lie over one another in the order they are drawn, so that view is
the drawing itself.

Units here are pixels of the drawing (ten to a hundredth of the bike's length) until the
mesh is written, and widths are in millimetres from the middle of the bike.
"""

import math
import sys
from io import BytesIO
from pathlib import Path

import cv2
import numpy as np
import scipy.ndimage as nd
from PIL import Image
from scipy.interpolate import LinearNDInterpolator
from scipy.spatial import Delaunay

sys.path.insert(0, str(Path(__file__).parent / "drawn"))
from bike import DEFS, KINDS, MAP, Drawing, ordered

# What the drawing shows of the far side has a side of its own here.
FAR = ("far", "Far")
RIGHT = {"exhaust", "kick", "kickpeg", "kickarm"}
CELL = 4  # pixels to one cell of the depth map
STEP = 34  # pixels between points inside a part


def parts_of(bike):
    """Each part with its kind and the shapes that draw it, back to front."""
    g = Drawing()
    out = []
    for name, spec in ordered(bike):
        if name.endswith(FAR):
            continue
        kind = spec.get("is", name if name in KINDS else "shape")
        start = len(g.out)
        KINDS[kind](g, spec)
        out.append((name, kind, spec, "".join(g.out[start:])))
    return out, DEFS + "".join(g.defs)


def pictures(page, parts, defs):
    """One picture with every part in a place of its own, and where each one is."""
    svg = '<svg xmlns="http://www.w3.org/2000/svg">'
    boxes = page.evaluate(
        """([defs, parts, svg]) => { document.body.innerHTML = svg + `<defs>${defs}</defs>` +
        parts.map((p, i) => `<g id="p${i}">${p}</g>`).join('') + '</svg>'
        return parts.map((_, i) => { const b = document.getElementById('p' + i).getBBox(); return [b.x, b.y, b.width, b.height] }) }""",
        [defs, [p[3] for p in parts], svg],
    )
    boxes = [
        (math.floor(x) - 6, math.floor(y) - 6, math.ceil(w) + 13, math.ceil(h) + 13)
        for x, y, w, h in boxes
    ]
    wide = 1600
    places, x, y, row = {}, 24, 0, 24
    # The first corner holds plain colours for what no drawing shows.
    for i in sorted(range(len(boxes)), key=lambda i: -boxes[i][3]):
        w, h = boxes[i][2:]
        if x + w > wide:
            x, y, row = 0, y + row, 0
        places[i] = (x, y)
        x, row = x + w, max(row, h)
    tall = y + row
    shots = []
    for extra in ("", MAP):
        inside = "".join(
            f'<svg x="{places[i][0]}" y="{places[i][1]}" width="{b[2]}" height="{b[3]}" viewBox="{b[0]} {b[1]} {b[2]} {b[3]}">{parts[i][3]}</svg>'
            for i, b in enumerate(boxes)
        )
        page.set_viewport_size({"width": wide, "height": tall})
        page.set_content(
            f'<style>html,body{{margin:0;background:none}}</style>{extra}<svg xmlns="http://www.w3.org/2000/svg" style="display:block" width="{wide}" height="{tall}"><defs>{defs}</defs>{inside}</svg>'
        )
        shot = page.screenshot(omit_background=True)
        shots.append(np.array(Image.open(BytesIO(shot)).convert("RGBA")).astype(float))
    return shots, boxes, places


def material(shots):
    """The picture ready for painting: how much of each pixel is paint goes in its alpha."""
    colour, paint = shots
    solid = colour[..., 3] > 110
    share = np.where(solid, paint[..., 0] / 255 * (paint[..., 3] / 255), 0)
    r, g, b = colour[..., 0], colour[..., 1], colour[..., 2]
    tone = np.clip(80 + 0.59 * r + 0.22 * g, 60, 255)
    key = np.minimum(r, b) - g
    rest = np.where(
        ((share > 0) & (key > 12))[..., None], g[..., None] + 12, colour[..., :3]
    )
    rgb = tone[..., None] * share[..., None] + rest * (1 - share[..., None])
    inside = nd.binary_erosion(solid)
    near = nd.distance_transform_edt(
        ~inside, return_indices=True, return_distances=False
    )
    out = np.dstack([rgb[tuple(near)], np.where(solid, 255 - 191 * share, 0)])
    for i, ink in enumerate(((22, 23, 25), (38, 40, 43), (176, 180, 184), (12, 13, 14))):
        out[0:12, 6 * i : 6 * i + 6] = (*ink, 255)
    return out.astype("uint8"), solid


BLACK, RUBBER, METAL, VOID = ((6 * i + 3, 6) for i in range(4))


def widths(bike):
    """Half the width of the bodywork in mm from tail to nose, how far back from its edge
    the front reaches that, and how much of it there is at the edge."""
    names = set(bike)
    scooter = bool(names & {"floor", "legshield", "inside", "tunnel"}) and "tank" not in names
    tank = any("tank" in n for n in names)
    if scooter:
        points, nose = [(0, 60), (12, 105), (30, 140), (45, 145), (60, 170), (75, 195), (90, 130), (100, 80)], (45, 0.5)
    elif tank:
        points, nose = [(0, 45), (12, 80), (30, 110), (45, 125), (60, 150), (75, 165), (90, 120), (100, 70)], (160, 0.22)
    else:
        points, nose = [(0, 45), (12, 85), (30, 108), (45, 112), (60, 145), (72, 160), (85, 115), (100, 70)], (70, 0.38)
    xs, ys = zip(*points)
    return lambda x: np.interp(x, xs, ys), *nose


class Side:
    """One side of the bike: how far out it reaches so far, cell by cell."""

    def __init__(self, shape, sign):
        self.reach = np.zeros(shape)
        self.sign = sign


class Solid:
    def __init__(self, mesh, long, high_px, x0, unit):
        self.mesh, self.L, self.x0, self.unit = mesh, long, x0, unit

    def place(self, x, y, z):
        """Drawing pixels and mm outward to the model's own mm."""
        return np.stack(
            [(x - self.x0) * self.unit - self.L / 2, -y * self.unit, z], axis=-1
        )


def outline(mask, detail, apart=42):
    """The corners of a part, its holes included, and enough points between them."""
    grown = cv2.dilate(mask.astype("uint8"), np.ones((3, 3), "uint8"))
    lines, _ = cv2.findContours(grown, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    out = []
    for line in lines:
        if cv2.contourArea(line) < 26:
            continue
        points = cv2.approxPolyDP(line, detail, True)[:, 0].astype(float)
        dense = []
        for a, b in zip(points, np.roll(points, -1, axis=0)):
            n = max(1, int(np.hypot(*(b - a)) // apart))
            dense += [a + (b - a) * i / n for i in range(n)]
        if len(dense) > 2:
            out.append(np.array(dense))
    return out, grown > 0


def build(bike, page, row, mesh):
    """Fills the mesh. Returns its picture, its size and its wheels."""
    parts, defs = parts_of(bike)
    shots, boxes, places = pictures(page, parts, defs)
    atlas, solid = material(shots)
    AH, AW = solid.shape
    x0 = min(b[0] + 6 for b in boxes)
    x1 = max(b[0] + b[2] - 7 for b in boxes)
    top = -min(b[1] + 6 for b in boxes)
    L = int(row["lengthMm"] or 2000)
    unit = L / (x1 - x0)
    H = round(top * unit)
    s = Solid(mesh, L, top, x0, unit)
    body, taper, tip = widths(bike)
    wheels = {n: sp for n, k, sp, _ in parts if k == "wheel"}
    small = bool(wheels["rear"]["r"] * 10 * unit < 260)
    half = {
        "front": (45 if small else 50) + 6 * (wheels["front"].get("tyre", 3) - 3),
        "rear": (52 if small else 62) + 9 * (wheels["rear"].get("tyre", 3) - 3),
    }
    half = {k: float(np.clip(v, 40, 95)) for k, v in half.items()}
    gx, gy = math.ceil((x1 - x0 + 60) / CELL), math.ceil((top + 60) / CELL)
    ox, oy = x0 - 30, -top - 30

    def crop(i):
        (px, py), (_, _, w, h) = places[i], boxes[i]
        return np.s_[py : py + h, px : px + w]

    # Where there is bodywork at all, and how far inside its edge each place is.
    whole = np.zeros((gy * CELL, gx * CELL), bool)
    for i, (name, kind, spec, _) in enumerate(parts):
        if kind == "shape" and spec.get("look") != "screen" and not guard(name):
            m = solid[crop(i)]
            y, x = boxes[i][1] - oy, boxes[i][0] - ox
            whole[y : y + m.shape[0], x : x + m.shape[1]] |= m
    whole = nd.binary_closing(whole, iterations=9)
    depth = nd.distance_transform_edt(whole)[::CELL, ::CELL][:gy, :gx] * CELL
    column = (np.arange(gx) * CELL + ox) / 10
    # A nose runs nearly to a point, a tail less so.
    ahead = np.clip((column - 58) / 20, 0, 1)[None, :]
    round_ = 85 + (taper - 85) * ahead
    crown = np.sqrt(np.clip(1 - (1 - np.clip(depth / round_, 0, 1)) ** 2, 0, 1))
    thin = 0.42 + (tip - 0.42) * ahead
    bodywork = body(column)[None, :] * (thin + (1 - thin) * crown)
    bodywork = nd.gaussian_filter(bodywork, 3)

    grips = next((sp["to"] for _, k, sp, _ in parts if k == "grip"), None)
    pipes = [k for k, part in enumerate(parts) if part[1] == "exhaust"]

    def on_can(i):
        """Whether a part lies on the silencer, and so is only on its side."""
        if parts[i][1] not in ("shape", "bar", "arm"):
            return False
        own = solid[crop(i)]
        for k in pipes:
            if k >= i or not own.any():
                continue
            ys, xs = np.nonzero(own)
            ys, xs = ys + boxes[i][1] - boxes[k][1], xs + boxes[i][0] - boxes[k][0]
            can = solid[crop(k)]
            fits = (ys >= 0) & (xs >= 0) & (ys < can.shape[0]) & (xs < can.shape[1])
            if can[ys[fits], xs[fits]].sum() > 0.6 * len(ys):
                return True
        return False

    joints = np.zeros_like(whole)
    sides = [Side((gy, gx), 1), Side((gy, gx), -1)]
    for i, (name, kind, spec, _) in enumerate(parts):
        mask = solid[crop(i)]
        if not mask.any():
            continue
        if kind == "wheel":
            c = (spec["at"][0] * 10, -spec["at"][1] * 10)
            wheel(s, c, spec["r"] * 10, spec, half[name], places[i], boxes[i], (AW, AH))
            yy, xx = np.mgrid[:gy, :gx] * CELL
            inside = np.hypot(xx + ox - c[0], yy + oy - c[1]) < spec["r"] * 10
            for side in sides:
                side.reach[inside] = np.maximum(side.reach[inside], half[name])
            continue
        deep = nd.distance_transform_edt(mask)
        # A round lamp needs its curve kept, or it is a hexagon from the front.
        circle = spec.get("face") == "round"
        lines, grown = outline(mask, *((0.6, 7) if circle else (1.6, 42)))
        if not lines:
            continue
        for side in sides:
            if side.sign < 0 and (kind == "exhaust" or name in RIGHT or on_can(i)):
                continue
            if side.sign > 0 and kind == "chain":
                continue
            solidify(
                s, side, name, kind, spec, mask, deep, lines, grown,
                boxes[i], places[i], (ox, oy), bodywork, half, wheels, unit, (AW, AH), grips,
            )
        # What reaches out to the sides has air behind it.
        if kind not in ("grip", "mirror", "blinker", "peg", "pedal", "chain"):
            y, x = boxes[i][1] - oy, boxes[i][0] - ox
            joints[y : y + mask.shape[0], x : x + mask.shape[1]] |= mask
    seal(s, joints, (ox, oy), bodywork, (AW, AH))
    bars(s, bike, parts, (AW, AH), half, wheels)
    across = max(2 * max(side.reach.max() for side in sides), 640)
    axles = [
        ((wheels[n]["at"][0] * 10 - x0) * unit, wheels[n]["r"] * 10 * unit, wheels[n]["r"] * 10 * unit, 2 * half[n])
        for n in ("rear", "front")
    ]
    return atlas, (L, H, round(min(across, 900))), axles, [(0, 0, 0), hanger(parts, boxes, places, solid, s)]


def seal(s, mask, origin, bodywork, size):
    """Panels never quite meet. What shows between them is dark, not the sky."""
    disc = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13))
    shut = cv2.morphologyEx(mask.astype("uint8"), cv2.MORPH_CLOSE, disc) > 0
    gaps = nd.binary_opening(shut & ~mask, iterations=1)
    near = cv2.dilate(gaps.astype("uint8"), np.ones((9, 9), "uint8")) > 0
    lines, grown = outline(near & shut, 1.6)
    if not lines:
        return
    points = np.unique(np.concatenate(lines).round(1), axis=0)
    triangles = Delaunay(points).simplices
    at = points[triangles].mean(1).round().astype(int)
    triangles = triangles[grown[at[:, 1], at[:, 0]]]
    j = np.clip((points[:, 1] // CELL).astype(int), 0, bodywork.shape[0] - 1)
    i = np.clip((points[:, 0] // CELL).astype(int), 0, bodywork.shape[1] - 1)
    dark = np.broadcast_to(np.array([VOID[0] / size[0], VOID[1] / size[1]]), (len(points), 2))
    for sign in (1, -1):
        p = s.place(points[:, 0] + origin[0], points[:, 1] + origin[1], bodywork[j, i] * 0.4 * sign)
        s.mesh.free(p, dark, np.tile([0.0, 0, sign], (len(points), 1)), triangles, sign > 0)


def hanger(parts, boxes, places, solid, s):
    """Where the number plate hangs: on the back of its holder, or else of the mudflap."""
    found = {n: i for i, (n, k, _, _) in enumerate(parts) if k == "shape"}
    for name in ("plate", "holder", "hangplate", "backplate", "flap", "tail"):
        i = found.get(name)
        if i is None:
            continue
        x, y, w, h = boxes[i]
        px, py = places[i]
        mask = solid[py : py + h, px : px + w]
        rows = np.flatnonzero(mask.any(1))
        if len(rows) * s.unit < 70 or (x + mask.argmax(1)[rows].min() - s.x0) * s.unit > 420:
            continue
        back = (x + mask.argmax(1)[rows] - s.x0) * s.unit - s.L / 2
        high = -(y + rows) * s.unit
        # A backrest or a high tail is no place for it.
        if name in ("flap", "tail") and high.min() > 640:
            continue
        # The steepest hundred millimetres: a plate stands up, a flap trails off below it.
        best = None
        for top in np.arange(high.max() - 4, high.min() + 96, -8):
            on = (high <= top) & (high >= top - 100)
            if on.sum() < 6:
                continue
            slope, _ = np.polyfit(high[on], back[on], 1)
            cost = abs(slope) + 0.004 * (high.max() - top)
            if best is None or cost < best[0]:
                best = cost, back[on].min(), top - 50, np.clip(slope, -0.7, 0.7)
        if best:
            _, x, y, slope = best
            # Clear of a lamp that reaches further back above it.
            for k, (_, kind, _, _) in enumerate(parts):
                if kind != "shape":
                    continue
                (bx, by, bw, bh), (qx, qy) = boxes[k], places[k]
                part = solid[qy : qy + bh, qx : qx + bw]
                level = np.flatnonzero(part.any(1))
                level = level[np.abs(-(by + level) * s.unit - y) < 36]
                if len(level):
                    x = min(x, (bx + part.argmax(1)[level].min() - s.x0) * s.unit - s.L / 2)
            return x - 9, y, slope * 110
    return 0, 0, 0


def make(bike, page, row, sheet, path, mesh):
    """Builds it and writes its files. Returns the outline of the flat drawing."""
    atlas, size, axles, plates = build(bike, page, row, mesh)
    mesh.write(path, size, axles, atlas, plates, cycle=True)
    r, g, b = np.array(Image.open(sheet).convert("RGB")).astype(int).transpose(2, 0, 1)
    mask = g - np.maximum(r, b) < 24
    y, x = np.where(mask)
    return mask[y.min() : y.max() + 1, x.min() : x.max() + 1]


def guard(name):
    low = name.lower()
    return any(w in low for w in ("mudguard", "mudback", "hugger", "fender", "flap", "holder", "plate"))


def solidify(s, side, name, kind, spec, mask, deep, lines, grown, box, place, origin, bodywork, half, wheels, unit, size, grips):
    """One part on one side: its face, and the walls from its edge back to the middle."""
    bx, by = box[:2]
    ox, oy = origin
    h, w = mask.shape
    low = name.lower()
    look = spec.get("look", "")
    ys, xs = np.mgrid[0:h:CELL, 0:w:CELL]
    cy = np.clip((ys + by - oy) // CELL, 0, side.reach.shape[0] - 1)
    cx = np.clip((xs + bx - ox) // CELL, 0, side.reach.shape[1] - 1)
    under = side.reach[cy, cx]
    here = mask[ys, xs]
    fat = np.clip(deep[ys, xs], 0.8, None) * unit
    # Half the thickness of a tube, all across it, and rounder towards its middle.
    girth = np.clip(nd.maximum_filter(deep, 31)[ys, xs], 1.2, None) * unit
    plump = girth * (0.55 + 0.45 * np.sqrt(np.clip(1 - (1 - fat / girth) ** 2, 0, 1)))
    X = xs + bx
    middle = (float(xs[here].mean()) + bx if here.any() else bx) / 10
    rise = -(float(ys[here].mean()) + by if here.any() else by) / 10
    front, rear = wheels["front"], wheels["rear"]
    nearer = "front" if abs(middle - front["at"][0]) < abs(middle - rear["at"][0]) else "rear"
    tyre = half[nearer]
    close = math.dist((middle, rise), wheels[nearer]["at"]) < wheels[nearer]["r"] * 1.5
    hollow = None  # how far in the part goes, when it does not reach the middle
    lift = 2.5  # mm over whatever is beneath

    if kind == "fork":
        at = tyre + 26 + spec.get("width", 2.4) * 5 * unit
        face, hollow = at + np.minimum(plump, 30), at - np.minimum(plump, 30)
        under = np.zeros_like(under)
    elif kind == "shock":
        foot = math.dist(spec["foot"], rear["at"]) < rear["r"] * 0.75
        at = half["rear"] + 34 if foot else 0
        face, hollow = at + np.minimum(plump, 30), (at - np.minimum(plump, 30) if foot else None)
    elif kind == "exhaust":
        at = half["rear"] + 62
        t = np.minimum(plump, 60)
        start = spec["can"][1][0] * 10 if "can" in spec else -1e6
        at = np.where(X > start, np.clip(at - (X - start) * 0.25, 70, None), at)
        face, hollow = at + t, at - t
    elif kind == "chain":
        face = np.full(xs.shape, half["rear"] + 14.0)
        hollow = face - 12
        under = np.zeros_like(under)
    elif kind == "grip":
        # From the switches out to the end of the bar.
        a, b = np.array(spec["from"]) * 10, np.array(spec["to"]) * 10
        along = np.clip(((X - a[0]) * (b[0] - a[0])) / max((b[0] - a[0]) ** 2, 1), 0, 1.25)
        at = 345 - 125 * along
        t = np.minimum(plump, 21)
        face, hollow, under = at + t, at - t, np.zeros_like(under)
    elif kind == "mirror":
        # The glass faces back, so what the side shows of it is only its edge.
        head = np.clip((girth - 11) / 12, 0, 1)
        t = plump * (1 - head) + head * 62 * (0.4 + 0.6 * np.sqrt(np.clip(fat / girth, 0, 1)))
        # It grows out of the handlebar, or out of the fairing on a sports bike.
        foot, top = np.array(spec["foot"]) * 10, np.array(spec["at"]) * 10
        j = int(np.clip((-foot[1] - oy) // CELL, 0, side.reach.shape[0] - 1))
        i = int(np.clip((foot[0] - ox) // CELL, 0, side.reach.shape[1] - 1))
        beside = float(side.reach[max(j - 8, 0) : j + 9, max(i - 8, 0) : i + 9].max())
        on_bar = grips is None or math.dist(spec["foot"], grips) < 9 or beside < 40
        root = 215 if on_bar else beside * 0.85
        way = ((X - foot[0]) * (top[0] - foot[0]) + (-(ys + by) - foot[1]) * (top[1] - foot[1])) / max(((top - foot) ** 2).sum(), 1)
        at = root + (285 - root) * np.clip(way, 0, 1)
        face, hollow, under = at + t, at - t, np.zeros_like(under)
    elif kind in ("peg", "pedal"):
        # Folded up against whatever carries it.
        t = np.minimum(plump, 14)
        face = np.full(xs.shape, float(np.median(under[here])) + 4) + 2 * t
        hollow = face - 2 * t
    elif kind == "caliper":
        at = tyre + 8
        face, hollow = np.full(xs.shape, at + 26.0), np.full(xs.shape, at - 14.0)
        under = np.zeros_like(under)
    elif kind == "blinker" or low.startswith("blinker"):
        t = np.clip(plump, 4, 26)
        face, hollow, under = 132 + t, 100 - t * 0.2, np.zeros_like(under)
    elif kind in ("bar", "arm"):
        t = np.minimum(plump, 14)
        base = tyre + 22 if close else bodywork[cy, cx] * 0.72
        face = base + t
        hollow = face - 2 * t
        lift = 1.5
    elif kind in ("engine", "boxer"):
        wide = 270 if kind == "boxer" else 138
        face = wide * (0.66 + 0.34 * np.sqrt(np.clip(1 - (1 - np.clip(fat / 70, 0, 1)) ** 2, 0, 1)))
    elif guard(name):
        plain = np.sqrt(np.clip(1 - (1 - np.clip(fat / 26, 0, 1)) ** 2, 0, 1))
        wide = tyre + 16 if "plate" not in low else 85
        face = wide * (0.55 + 0.45 * plain)
    elif look == "screen" or "screen" in low:
        face = 128 * (0.35 + 0.65 * np.sqrt(np.clip(fat / 60, 0, 1)))
    else:
        face = bodywork[cy, cx].copy()
        if look == "void":
            face *= 0.62
        elif "seat" in low or "pillion" in low:
            plain = np.sqrt(np.clip(1 - (1 - np.clip(fat / 34, 0, 1)) ** 2, 0, 1))
            face = np.clip(face, 96, 150) * (0.62 + 0.38 * plain)
        elif "tank" in low:
            plain = np.sqrt(np.clip(1 - (1 - np.clip(fat / 75, 0, 1)) ** 2, 0, 1))
            face = 140 * (0.4 + 0.6 * plain)

    if spec.get("face") == "round":
        # A round lamp, and the bowl it sits in: as wide at each height as a circle is.
        top, foot = float(ys[here].min()), float(ys[here].max())
        level = np.clip((ys - (top + foot) / 2) / max((foot - top) / 2, 1), -1, 1)
        face = np.maximum((foot - top) / 2 * unit * np.sqrt(1 - level**2), 4)
        under = np.zeros_like(under)
    face = np.broadcast_to(np.asarray(face, float), xs.shape).copy()
    # Over whatever is already there, eased so that it bends instead of stepping.
    need = np.where(here, under + lift, 0)
    need = nd.maximum_filter(need, 3)
    push = np.maximum(face, need)
    for _ in range(0 if spec.get("face") == "round" else 3):
        push = np.maximum(nd.gaussian_filter(push, 2.2, mode="nearest"), need)
    if hollow is not None:
        hollow = np.broadcast_to(np.asarray(hollow, float), xs.shape) + (push - face)
    face = push

    sample = lambda field, p: nd.map_coordinates(
        field, [p[:, 1] / CELL, p[:, 0] / CELL], order=1, mode="nearest"
    )
    edge = np.concatenate(lines)
    step = float(np.clip(deep.max() * 0.9, 9, STEP))
    grid = np.mgrid[step / 2 : w : step, step / 2 : h : step].reshape(2, -1).T
    if len(grid):
        inner = deep[np.clip(grid[:, 1].astype(int), 0, h - 1), np.clip(grid[:, 0].astype(int), 0, w - 1)]
        grid = grid[inner > min(9, deep.max() * 0.45)]
    points = np.concatenate([edge, grid]) if len(grid) else edge
    points = np.unique(points.round(1), axis=0)
    if len(points) < 3:
        return
    try:
        triangles = Delaunay(points).simplices
    except Exception:
        return
    middles = points[triangles].mean(1)
    keep = grown[
        np.clip(middles[:, 1].round().astype(int), 0, h - 1),
        np.clip(middles[:, 0].round().astype(int), 0, w - 1),
    ]
    triangles = triangles[keep]
    if not len(triangles):
        return
    ahead, up = np.gradient(face, axis=1) / (CELL * unit), np.gradient(face, axis=0) / (CELL * unit)
    z = sample(face, points)
    # The next part goes over the solid itself, which between its points is flat.
    flat = LinearNDInterpolator(points, z)(xs[here], ys[here])
    flat = np.where(np.isnan(flat), face[here], np.maximum(flat, face[here]))
    np.maximum.at(side.reach, (cy[here], cx[here]), flat)
    n = np.stack([-sample(ahead, points), sample(up, points), np.ones(len(points))], 1)
    # Round over at the edge, so that light runs along it.
    n[:, :2] = np.clip(n[:, :2], -1.6, 1.6)
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    uv = lambda p: np.stack([(p[:, 0] + place[0] + 0.5) / size[0], (p[:, 1] + place[1] + 0.5) / size[1]], 1)
    p = s.place(points[:, 0] + bx, points[:, 1] + by, z * side.sign)
    s.mesh.free(p, uv(points), n * [1, 1, side.sign], triangles, side.sign > 0)
    if hollow is not None and kind not in ("bar", "arm", "chain", "caliper", "peg", "pedal"):
        p = s.place(points[:, 0] + bx, points[:, 1] + by, sample(hollow, points) * side.sign)
        s.mesh.free(p, uv(points), n * [1, 1, -side.sign], triangles, side.sign < 0)
    # A pair of lamps in a fairing wraps round its corners. One on the handlebar, or on a
    # bike with no fairing, goes right across.
    wraps = (
        look in ("lens", "clear")
        and middle > 60
        and grips is not None
        and rise < grips[1] - 11
        and np.mean(under[here] > 30) > 0.6
    )
    # The walls. Each takes the colour just inside the edge it stands on.
    # Its rim is drawn with a line of light and one of shade, which across a wall would
    # be stripes.
    depth = 8 if deep.max() > 16 else 2
    if look in ("black", "seat", "dark", "void", "") and deep.max() > 30:
        depth = 16
    if look in ("lens", "clear", "red", "amber"):
        depth = deep.max() * 0.75
    pull = nd.distance_transform_edt(deep < depth, return_indices=True, return_distances=False)
    for line in lines:
        m = len(line)
        q = np.concatenate([line, line[:1]])
        iy, ix = np.clip(q[:, 1].astype(int), 0, h - 1), np.clip(q[:, 0].astype(int), 0, w - 1)
        within = np.stack([pull[1][iy, ix], pull[0][iy, ix]], 1).astype(float)
        out = sample(face, q)
        back = sample(hollow, q) if hollow is not None else np.zeros(m + 1)
        along = np.gradient(q, axis=0)
        away = np.stack([along[:, 1], -along[:, 0]], 1)
        away /= np.maximum(np.linalg.norm(away, axis=1, keepdims=True), 1e-6)
        probe = (q + away * 5).astype(int)
        outside = ~grown[np.clip(probe[:, 1], 0, h - 1), np.clip(probe[:, 0], 0, w - 1)]
        away = np.where(outside[:, None], away, -away)
        # A wall nobody can see, because its neighbour stands as high, is left out.
        fx = np.clip(((q[:, 0] + away[:, 0] * 7 + bx - ox) // CELL).astype(int), 0, side.reach.shape[1] - 1)
        fy = np.clip(((q[:, 1] + away[:, 1] * 7 + by - oy) // CELL).astype(int), 0, side.reach.shape[0] - 1)
        bare = side.reach[fy, fx] < out - 7
        if wraps:
            back = np.maximum(back, out * 0.5)
        flat = np.stack([away[:, 0], -away[:, 1], np.full(m + 1, 0.0)], 1)
        # Round a corner the picture carries on, folded over, instead of stretching.
        rows, skins = [], []
        for part in (0, 0.5, 1):
            z = out + (back - out) * part
            # The back of a dark panel is plain. Folds in its side would only smear there.
            plain = (away[:, 0] < 0) & (look not in ("paint", "red", "amber", "lens", "clear"))
            shift = np.abs(out - z) / unit * 0.75 * np.abs(away[:, 0]) ** 2 * ~plain
            sx = np.clip(within[:, 0] - np.sign(away[:, 0]) * shift, 0, w - 1).astype(int)
            sy = np.clip(within[:, 1], 0, h - 1).astype(int)
            rows.append(s.place(q[:, 0] + bx, q[:, 1] + by, z * side.sign))
            skins.append(uv(np.stack([pull[1][sy, sx], pull[0][sy, sx]], 1).astype(float)))
        # What faces up or down needs no fold in the middle.
        facing = np.abs(away[:, 0]) > 0.45
        s.mesh.wall(rows, skins, flat, bare, facing)


def wheel(s, c, r, spec, half, place, box, size):
    """A round tyre, both faces of the wheel cut out between the spokes, and its barrel."""
    band = spec.get("tyre", 3) * 10
    bead = r - band
    t = np.linspace(0, 2 * np.pi, 41)
    # Radius in the drawing, how far out it stands, and how much it faces outward.
    rings = [
        (0, 0.5, 1), (bead * 0.34, 0.46, 1), (bead * 0.9, 0.46, 1), (bead, 0.62, 0.8),
        (r - band * 0.62, 0.94, 0.85), (r - band * 0.34, 1, 0.45), (r - band * 0.12, 0.78, 0.2), (r, 0.3, 0.05), (r, 0, 0),
    ]
    uv = lambda x, y: np.stack(
        [(x - box[0] + place[0] + 0.5) / size[0], (y - box[1] + place[1] + 0.5) / size[1]], -1
    )
    for sign in (1, -1):
        p, st, n = [], [], []
        for radius, out, facing in rings:
            x, y = c[0] + radius * np.cos(t), c[1] - radius * np.sin(t)
            p.append(s.place(x, y, np.full(len(t), half * out * sign)))
            seen = min(radius, r - 3)
            st.append(uv(c[0] + seen * np.cos(t), c[1] - seen * np.sin(t)))
            flat = math.sqrt(1 - min(facing, 1) ** 2)
            n.append(np.stack([np.cos(t) * flat, np.sin(t) * flat, np.full(len(t), facing * sign)], 1))
        s.mesh.sheet(np.stack(p), np.stack(st), np.stack(n))
    # Inside of the rim, seen through the spokes, and the hub.
    plain = np.broadcast_to(np.array([RUBBER[0] / size[0], RUBBER[1] / size[1]]), (2, len(t), 2))
    for radius, out, way in ((bead * 0.9, 0.5, -1), (22, 0.95, 1)):
        x, y = c[0] + radius * np.cos(t), c[1] - radius * np.sin(t)
        p = np.stack([s.place(x, y, np.full(len(t), half * out * k)) for k in (1, -1)])
        n = np.stack([np.cos(t) * way, np.sin(t) * way, 0 * t], 1)
        s.mesh.sheet(p, plain, np.stack([n, n]))


def tube(s, a, b, radius, colour, size):
    """A plain round tube between two places, each x, y in pixels and z in mm."""
    a, b = s.place(a[0], a[1], a[2]), s.place(b[0], b[1], b[2])
    line = (b - a) / max(np.linalg.norm(b - a), 1e-6)
    one = np.cross(line, [0, 1, 0] if abs(line[1]) < 0.9 else [1, 0, 0])
    one /= np.linalg.norm(one)
    two = np.cross(line, one)
    t = np.linspace(0, 2 * np.pi, 9)
    n = one * np.cos(t)[:, None] + two * np.sin(t)[:, None]
    p = np.stack([a + n * radius, b + n * radius])
    st = np.broadcast_to(np.array([colour[0] / size[0], colour[1] / size[1]]), (2, 9, 2))
    s.mesh.sheet(p, st, np.stack([n, n]))


def bars(s, bike, parts, size, half, wheels):
    """What a side view cannot show: the bar between the grips, the axles and the yokes."""
    by = {n: (k, sp) for n, k, sp, _ in parts}
    for name, (kind, spec) in by.items():
        if kind == "grip":
            x, y = spec["to"][0] * 10, -spec["to"][1] * 10
            for sign in (1, -1):
                tube(s, (x, y, 212 * sign), (x + 22, y + 26, 60 * sign), 12, BLACK, size)
            tube(s, (x + 22, y + 26, 62), (x + 22, y + 26, -62), 13, BLACK, size)
        if kind == "fork":
            x, y = spec["top"][0] * 10, -spec["top"][1] * 10
            out = half["front"] + 40
            tube(s, (x, y + 14, out), (x, y + 14, -out), 20, BLACK, size)
            # The headlamp, the dash and the bar all hang from the steering stem.
    for name in ("front", "rear"):
        x, y = wheels[name]["at"][0] * 10, -wheels[name]["at"][1] * 10
        out = half[name] + 34
        tube(s, (x, y, out), (x, y, -out), 11, METAL, size)
