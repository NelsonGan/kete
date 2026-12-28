# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "pillow", "scipy", "opencv-python-headless"]
# ///
"""Turns the flat views the kits draw into a small 3D model. Run batch.py."""

import json
import struct
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as nd

BIKES = {"adventure", "cruiser", "kapcai", "naked", "scooter", "sport"}


def glass(image):
    h, w = image.shape[:2]
    dark = image[:, w // 3 : 2 * w // 3].mean((1, 2)) < 125
    idx = np.where(dark[: int(h * 0.44)])[0]
    if len(idx) < h * 0.06:
        raise ValueError("end glass not found")
    return 1 - idx[-1] / h, np.clip(1 - idx[0] / h, 0.90, 0.97)


def calibrate(rgb, mask, L, H):
    h, w = mask.shape
    bottom = mask[::-1].argmax(0)
    floor = np.clip(np.median(bottom[int(0.39 * w) : int(0.61 * w)]) / h, 0.065, 0.29)
    # Fit a ground-tangent circle to the two exposed tyre arcs. Measuring
    # across rows rejects mudflaps, isolated green speckles and central shadows.
    wheels = []
    for a, b in [(0, 0.45), (0.55, 1)]:
        centers = []
        radii = []
        for dy in np.linspace(0.022, 0.82 * floor, 13):
            xs = np.where(mask[int((1 - dy) * h), int(a * w) : int(b * w)])[0] + int(
                a * w
            )
            runs = np.split(xs, np.where(np.diff(xs) > 1)[0] + 1)
            run = max(runs, key=len)
            if len(run) < w * 0.025:
                continue
            center = (run[-1] + run[0]) / 2
            half = len(run) / 2
            centers.append(center)
            radii.append((half * half + (dy * h) ** 2) / (2 * dy * h))
        if not centers:
            raise ValueError("missing contact patch")
        cx = np.median(centers)
        radius = np.median(radii)
        if not 0.11 < radius / h < 0.32:
            raise ValueError(f"tyre radius {radius / h:.3f}")
        wheels.append((cx, radius))
    if not 0.47 < (wheels[1][0] - wheels[0][0]) / w < 0.83:
        raise ValueError("wheelbase")
    r = np.mean([z for _, z in wheels])
    # Blank every cap before resampling, even when the generator honoured
    # the prompt. Keep lug nuts outside a plain machined centre disc.
    yy, xx = np.mgrid[:h, :w]
    for cx, _ in wheels:
        d = np.hypot(xx - cx, yy - (h - r)) / r
        rgb[d < 0.144] = 32
        rgb[d < 0.123] = np.clip(130 - 300 * (yy[d < 0.123] - (h - r)) / r, 65, 185)[
            :, None
        ]
    return floor, [(x / w * L, r / h * H) for x, _ in wheels]


def crop(path, paint=None):
    """The four views on a sheet, or the same four pieces of its paint map."""
    im = np.asarray(Image.open(path).convert("RGBA"))
    r, g, b, a = im.astype(float).transpose(2, 0, 1)
    mask = ((a > 150) & (g - np.maximum(r, b) < 24)).astype("uint8")
    _, labels, stats, _ = cv2.connectedComponentsWithStats(mask)
    if paint is not None:
        im = np.asarray(Image.open(paint).convert("RGBA"))
    boxes = []
    for i, (x, y, w, h, n) in enumerate(stats[1:], 1):
        if n < mask.size * 0.035:
            continue
        m = labels[y : y + h, x : x + w] == i
        # Pad projection boundaries with the nearest interior colour.
        m = nd.binary_erosion(m, iterations=2)
        inner = nd.binary_erosion(m, iterations=2)
        pixels = im[y : y + h, x : x + w, :3][
            tuple(
                nd.distance_transform_edt(
                    ~inner, return_indices=True, return_distances=False
                )
            )
        ]
        if w < mask.shape[1] * 0.7:
            # Past the corners of an end view's roof is more roof, not the black seal
            # of the door below it.
            top = int(h * 0.11)
            colour = np.median(pixels[int(h * 0.02) : int(h * 0.05), w // 3 : 2 * w // 3], (0, 1))
            past = ~nd.binary_erosion(m, iterations=9, border_value=0)[:top]
            past[: int(h * 0.02)] = False
            pixels = pixels.copy()
            pixels[:top][past] = colour
        boxes.append((x, y, pixels, m))
    boxes.sort(key=lambda b: b[1])
    if len(boxes) == 4:
        boxes[1:3] = sorted(boxes[1:3], key=lambda b: b[0])
    return [(rgb, m) for _, _, rgb, m in boxes]


def bounds(mask):
    return np.stack(
        (mask.argmax(1), mask.shape[1] - 1 - mask[:, ::-1].argmax(1)), axis=1
    )


def trim(view, mirrors=False):
    rgb, m = view
    # Remove shark fins, antennas and mirrors from the loft.
    start = np.argmax(m.mean(1) > 0.18)
    half = m.shape[1] // 2
    radius = half
    if mirrors:
        radius = int(
            np.percentile(
                np.diff(bounds(m), axis=1)[int(len(m) * 0.43) : int(len(m) * 0.78)], 94
            )
            / 2
        )
    return rgb[start:, half - radius : half + radius], m[
        start:, half - radius : half + radius
    ]


def material(rgb, paint):
    """The picture evened out for repainting, with how much of each pixel is paint."""
    v = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(float)
    # Preserve high-frequency creases, remove broad lighting gradients.
    low = nd.gaussian_filter(np.maximum(v, 185), 18)
    tone = np.clip(222 + (v - 226) * 0.83 - (low - 226) * 0.56, 75, 255)
    out = rgb * (1 - paint[..., None]) + tone[..., None] * paint[..., None]
    return np.dstack((out, 255 - 191 * np.round(paint * 5) / 5)).astype("uint8")


class Mesh:
    def __init__(self):
        self.vertices = []
        self.indices = []

    def grid(self, p, uv, kind=0, end=0, top=0, normals=None):
        h, w = p.shape[:2]
        if normals is None:
            dy, dx = np.gradient(p, axis=(0, 1))
            normals = np.cross(dx, dy)
            normals /= np.maximum(np.linalg.norm(normals, axis=2, keepdims=True), 1e-8)
        start = len(self.vertices)
        for j, i in np.ndindex(h, w):
            xyz = np.rint(10 * p[j, i]).astype(int)
            n = np.rint(127 * normals[j, i]).astype(int)
            st = np.rint(65535 * np.clip(uv[j, i], 0, 1)).astype(int)
            weights = [round(255 * (v[j, i] if np.ndim(v) else v)) for v in (end, top)]
            self.vertices.append(
                struct.pack("<3h3bB2H2B", *xyz, *n, kind, *st, *weights)
            )
            if i and j:
                k = start + j * w + i
                self.indices.extend([k - w - 1, k - w, k, k, k - 1, k - w - 1])

    def write(self, path, dims, wheels, atlas, plates=()):
        header = struct.pack(
            "<4sBB5H8H",
            b"KCAR",
            1,
            int(not wheels),
            len(self.vertices),
            len(self.indices),
            *dims,
            *(np.rint(wheels).astype(int).flatten() if wheels else [0] * 8),
        )
        blob = (
            header
            + b"".join(self.vertices)
            + np.asarray(self.indices, dtype="<u2").tobytes()
            + np.rint(np.asarray(plates, dtype=float)).astype("<i2").tobytes()
        )
        path.parent.mkdir(parents=True, exist_ok=True)
        path.with_suffix(".kcar").write_bytes(blob)
        tex = path.with_suffix(".webp")
        for quality in (88, 82, 76, 70, 64, 58):
            Image.fromarray(atlas).save(tex, quality=quality, method=5)
            if tex.stat().st_size + len(blob) < 260000:
                break
        print(
            path,
            len(self.vertices),
            len(self.indices) // 3,
            len(blob),
            tex.stat().st_size,
            quality,
        )


def wheel(mesh, x, r, tyre, L, H, W, sign, floor):
    # Revolved tread, rounded sidewall and a recessed alloy face.
    t = np.linspace(0, 2 * np.pi, 33)
    radius = np.array([0, 0.59, 0.68, 0.87, 0.97, 1, 1, 0.93, 0])[:, None]
    depth = np.array([0.045, 0.025, 0, 0.025, 0.10, 0.24, 0.82, 1, 1])[:, None]
    dx = radius * r * np.cos(t)
    dy = radius * r * np.sin(t)
    z = sign * (W / 2 - 18 - depth * tyre) + 0 * dx
    p = np.stack([dx + x - L / 2, dy + r, z], axis=2)
    # Rear and tread surfaces must never sample the alloy face.
    sample = np.array([0, 0.59, 0.68, 0.87, 0.93, 0.93, 0.93, 0.93, 0.93])[:, None] * r
    uv = np.stack(
        [(x + sample * np.cos(t)) / L, 1 - (r + sample * np.sin(t)) / H], axis=2
    )
    normal = np.stack(
        [
            dx / r,
            dy / r,
            sign
            * np.ones_like(dx)
            * np.array([8, 8, 6, 3, 0.7, 0, 0, -1, -8])[:, None],
        ],
        axis=2,
    )
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    rings = [0, 2, 3, 4, 5, 6, 8]
    mesh.grid(p[rings], uv[rings], 1, normals=normal[rings])
    # A horseshoe with a recessed black backing closes the wheel opening.
    a = np.linspace(0, np.pi, 17)
    xoff = np.r_[1, np.cos(a), -1] * r * 1.091
    yoff = np.r_[H * floor, r + r * 1.091 * np.sin(a), H * floor]
    depth = np.array([W * 0.50, W * 0.5 - tyre - 42, W * 0.5 - tyre - 42])[:, None]
    wx = np.array([1, 1, 0])[:, None] * xoff + x - L / 2
    wy = np.vstack([yoff, yoff, np.full_like(yoff, r)])
    wz = sign * depth + 0 * wx
    mesh.grid(np.stack([wx, wy, wz], axis=2), np.zeros((*wx.shape, 2)), 2)
    # The radial fan omits the two corners below hub height. A full liner
    # behind the tread meets the sill there even when the arch is low.
    sx, sy = np.meshgrid(
        [-1.105 * r, 1.105 * r], [floor * H, max(r, floor * H) + 0.1 * r]
    )
    backing = np.stack([sx + x - L / 2, sy, np.full_like(sx, wz[1, 0])], axis=2)
    mesh.grid(backing, np.zeros((2, 2, 2)), 2)


def mirror(mesh, anchor, L, H, W, sign, surface, black=False):
    # Anchor the door mirror at the sail panel. Separate the painted
    # cap from the smoked reverse face and dark mounting foot.
    u, v = anchor
    sx, sy = 107 / L, 82 / H
    a = np.linspace(0, 2 * np.pi, 13)
    y = np.array([-1.52, -1, -0.44, -0.22, 0.49, 0.87, 1])[:, None]
    radius = np.array([0.22, 0.48, 0.84, 1, 0.96, 0.69, 0])[:, None]
    dx = np.cos(a) * radius
    dz = np.sin(a) * radius
    foot = max(109, (W * 0.51 - surface + 25) / 1.12)
    z = (W * 0.51 + dz * 116 + np.minimum(0, y + 0.4) * foot) * sign
    p = np.stack([(u - 0.5 + dx * sx) * L, (1 - v + y * sy) * H + 0 * dx, z], axis=2)
    uv = np.stack([u + dx * sx, v - y * sy + 0 * dx], axis=2)
    normals = np.stack([dx, y + 0 * dx, dz * sign], axis=2)
    normals /= np.linalg.norm(normals, axis=2, keepdims=True)
    mesh.grid(
        p,
        uv,
        4,
        normals=normals,
        end=np.broadcast_to(np.clip((-y - 0.15) * 3, float(black), 1), dx.shape),
        top=np.clip((-dx - 0.4) * 7, 0, 1),
    )


def widths(view, levels):
    """How wide the body is at each height, as the end views show it."""
    shape = np.diff(bounds(view), axis=1).ravel() / view.shape[1]
    # The mirrors stick out for less than this much of the height. Draw the line
    # straight past them, from the pillar above to the door below.
    plain = nd.grey_opening(shape, size=int(len(view) * 0.28))
    rows = np.arange(len(shape))
    keep = ~nd.binary_dilation(shape - plain > 0.012, iterations=4)
    shape = np.minimum(np.interp(rows, rows[keep], shape[keep]), 1)
    shape = nd.gaussian_filter1d(shape, len(view) * 0.014)
    shape = np.interp(1 - levels, np.linspace(0, 1, len(view)), shape)
    return 1 + (np.clip(shape, 0.5, 1) - 1) * smoothstep(0.38, 0.55, levels)


def gutter(rgb, mask):
    """How far down the side drawing the strip of roof over the windows is, all
    along the car: the paint between them and its outline, or its roof rails."""
    h, w = mask.shape
    soft = cv2.blur(rgb, (5, 5)).astype(float)
    dark = (soft.mean(2) < 118) & (np.ptp(soft, axis=2) < 60)
    top = mask.argmax(0)
    rows = top + 2.0
    for x in range(w):
        painted = ~dark[top[x] + 2 : top[x] + int(h * 0.15), x]
        edges = np.flatnonzero(np.diff(np.r_[0, painted, 0]))
        starts, ends = edges[::2], edges[1::2]
        if len(starts) and max(ends - starts) > 2:
            i = np.argmax(ends - starts)
            rows[x] += starts[i] + min((ends[i] - starts[i]) * 0.45, h * 0.02)
    return nd.gaussian_filter1d(nd.median_filter(rows, int(w * 0.02)), w * 0.004) / h


def screens(told, levels):
    """Where glass meets pillar at every height, rear then front: how far back, how far
    out, and whether there is a screen there at all. Then how thick the pillars are."""
    posts, joins = np.full((len(levels), 2), 0.016), []
    for i, name in enumerate(("rear", "front")):
        rows = np.array(told.get(name, {}).get("rows", []))
        if len(rows) < 4:
            nothing = np.zeros(len(levels))
            joins.append((nothing, nothing + 1, nothing))
            continue
        at, back, post, out = rows.T
        at = at / 100
        posts[:, i] = np.interp(levels, at, post / 100)
        step = levels - at[0]
        inside = np.clip(0.5 + step / 0.06, 0, 1) * (step > -0.01)
        joins.append(
            (np.interp(levels, at, back / 100), np.interp(levels, at, out), inside)
        )
    return joins, posts


def plate_place(view, limits, levels, floor, L, H, W, front, told=None):
    """Where a number plate goes: the plainest 470 by 120 mm in the middle of an
    end, near where most cars have it, and how the car slopes there."""
    rgb, _ = view
    h, w = rgb.shape[:2]
    gray = cv2.GaussianBlur(rgb.mean(2).astype("float32"), (3, 3), 0)
    busy = abs(cv2.Sobel(gray, -1, 1, 0)) + abs(cv2.Sobel(gray, -1, 0, 1))
    half = int(235 / W * w)
    low, high, usual = (0.17, 0.36, 0.25) if front else (0.22, 0.6, 0.45)
    # A tall car's bumper ends higher, and the plate hangs on it, not under it.
    low = max(low, floor + 95 / H)
    usual, high = max(usual, low + 0.03), max(high, low + 0.08)
    best = None
    for y in np.arange(low, high, 0.006):
        rows = slice(int((1 - y - 60 / H) * h), int((1 - y + 60 / H) * h))
        cost = busy[rows, w // 2 - half : w // 2 + half].mean() + 60 * abs(y - usual)
        if best is None or cost < best[0]:
            best = cost, y
    y = told / 100 if told else best[1]
    ys = y + np.array([-55, -28, 0, 28, 55]) / H
    x = (np.interp(ys, levels, limits[:, int(front)]) - 0.5) * L
    lean = np.clip(x[-1] - x[0], -90, 90)
    # Clear of whatever bulges between its top and its foot.
    way = 1 if front else -1
    out = max(way * (x - lean * np.array([-0.5, -0.25, 0, 0.25, 0.5])))
    return way * (out + 9), y * H, lean


# How long a car of each shape usually is, for the ones nobody wrote down.
LENGTHS = {
    "hatch": 3950,
    "sedan": 4650,
    "coupe": 4400,
    "wagon": 4600,
    "suv": 4600,
    "crossover": 4600,
    "mpv": 4670,
    "van": 4700,
    "pickup": 5270,
}


def size(row, side, end):
    """Length, height and width in mm. What is not recorded is as the drawing has it:
    `side` is length over height, and `end` width over height."""
    length = int(row["lengthMm"] or LENGTHS[row["body"]])
    height = int(row["heightMm"] or round(length / side))
    return length, height, int(row["widthMm"] or round(np.clip(height * end, 1400, 2050)))


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def build(row, sheet, path):
    if row["body"] in BIKES:
        return card(row, sheet, path)
    s, f, b, t = crop(sheet)
    t, tm = t
    # The kit says what is paint and where the glass is, so nothing is guessed.
    ps, pf, pb, (pt, _) = crop(sheet, Path(sheet).with_suffix(".paint.png"))
    ps, pf, pb = trim(ps)[0], trim(pf, True)[0], trim(pb, True)[0]
    told = json.loads(Path(sheet).with_suffix(".json").read_text())
    rgb, mask = trim(s)
    rgb = rgb.copy()
    f, fm = f_ = trim(f, True)
    b, bm = b_ = trim(b, True)
    front, rear = glass(f), glass(b)
    h, w = mask.shape
    L, H, W = size(row, w / h, f.shape[1] / f.shape[0])
    if abs(w / h * H / L - 1) > 0.21:
        raise ValueError("side proportions")
    floor, axles = calibrate(rgb, mask, L, H)
    mesh = Mesh()
    wheels = []
    for x, r in axles:
        tyre = round(0.61 * r)
        wheels.append((x, r, r, tyre))
        for sign in [-1, 1]:
            wheel(mesh, x, r, tyre, L, H, W, sign, floor)
    pickup = row["body"] == "pickup"
    mid = tm[:, int(tm.shape[1] * 0.22) : int(tm.shape[1] * 0.76)].mean(1)
    rows = np.where(mid > 0.7)[0]
    t = t[rows[0] : rows[-1] + 1]
    tm = tm[rows[0] : rows[-1] + 1]
    # A contour per elevation, swept symmetrically round four corners.
    # Sample the near-horizontal parts of the hood and roof more densely.
    levels = np.unique(
        np.r_[
            np.linspace(floor, 0.95, 30),
            0.965,
            0.978,
            0.988,
            0.995,
            0.999,
            np.linspace(front[0] - 0.18, front[0], 8),
        ]
    )
    if pickup:
        rail = 1 - mask[:, int(w * 0.15)].argmax() / h
        cab = mask[int((1 - rail - 0.025) * h)].argmax() / w
        levels = np.unique(
            np.r_[levels, rail + np.array([-0.022, -0.004, 0.002, 0.006])]
        )
    limits = nd.gaussian_filter1d(bounds(mask).astype(float), h * 0.008, axis=0)
    limits = limits[np.clip(((1 - levels) * h).astype(int), 2, h - 3)] / w
    if pickup:
        limits[:, 0] = np.where(
            (levels > rail - 0.04) & (levels < rail),
            limits[np.searchsorted(levels, rail - 0.04), 0],
            limits[:, 0],
        )
        limits[:, 0] = np.where(
            (levels >= rail) & (levels < rail + 0.035), cab, limits[:, 0]
        )
    # A shallow elliptical crown blends into both pillars with a continuous
    # tangent, instead of following the antenna or individual roof pixels.
    start = np.searchsorted(levels, 0.95)
    center = limits[start].mean()
    crown = np.sqrt(np.maximum(0, (1 - levels[start:]) / (1 - levels[start])))
    limits[start:] = center + (limits[start] - center) * crown[:, None]
    plan = (
        nd.gaussian_filter1d(bounds(tm).astype(float), len(tm) * 0.022, axis=0)
        / tm.shape[1]
    )
    shapes = [widths(view, levels) for view in (bm, fm)]
    # Both ends show one outline above the belt, and the narrower is the truer: a
    # mirror or a load bed only ever adds to it.
    cabin = np.minimum(*shapes)[:, None]
    low = rail + 0.01 if pickup else 0.55
    share = smoothstep(low, low + (0.03 if pickup else 0.2), levels)
    shapes = [shape + (cabin[:, 0] - shape) * share for shape in shapes]
    over = gutter(rgb, mask)
    joins, posts = screens(told, levels)
    anchor = told["mirror"]
    surface = W / 2 * float(np.interp(1 - anchor[1], levels, cabin[:, 0]))
    for sign in [1, -1]:
        mirror(mesh, anchor, L, H, W, sign, surface, told["blackMirror"])
        parts = []
        for face in (0, 1):
            edge = limits[:, face, None]
            midx = limits.mean(1)[:, None]
            span = abs(midx - edge)
            direction = 1 - 2 * face
            half = shapes[face][:, None]
            # Rounded corner radii constrained by the overhead outline.
            q = np.array([0, 0.32, 0.56, 0.71, 0.81, 0.885, 0.94, 0.975, 0.994, 1])
            qx = np.array([0, 0.014, 0.05, 0.113, 0.195, 0.304, 0.447, 0.608, 0.79, 1])
            outline = np.interp(
                0.5 + q * 0.48, np.linspace(0, 1, len(plan)), plan[:, face]
            )
            radius = np.clip(abs(outline[-1] - outline[0]), 0.055, 0.105)
            rad = np.minimum(
                span * 0.8,
                radius * (1 + 0.36 * smoothstep(0.52, 0.8, levels[:, None])),
            )
            back, out, screen = (v[:, None] for v in joins[face])
            # Round the glass to where it ends, then across the pillar, which takes its
            # colour from the middle of itself in the side drawing.
            turn = np.array([0, 0.36, 0.62, 0.79, 0.9, 0.97, 1])
            bow = np.array([0, 0.03, 0.12, 0.27, 0.48, 0.77, 1])
            side = np.array([0.02, 0.93, 1])
            post = posts[:, face, None]
            spread = np.c_[turn * out, out + side * (1 - out)]
            depth = np.c_[bow * back, back + np.array([0.02, 0.75, 1]) * post]
            q = q + (spread - q) * screen
            x = edge + direction * (rad * qx + (depth - rad * qx) * screen)
            rad = x[:, -1:] * direction - edge * direction
            x = np.c_[x, x[:, -1:] + (midx - x[:, -1:]) * np.linspace(0.18, 1, 5)]
            z = np.c_[q, np.ones((len(levels), 5))]
            y = np.broadcast_to(levels[:, None], x.shape).copy()
            # Blend end outlines into a common cabin width at the B pillar.
            blend = np.clip(abs(x - edge) / np.maximum(span, 0.001), 0, 1)
            width = half * (1 - blend) + cabin * blend
            width -= 0.022 * (1 - smoothstep(floor, 0.27, y))
            width *= np.where(y > 0.95, np.sqrt(np.clip((1 - y) / 0.05, 0, 1)), 1)
            z *= width
            end = np.tile(
                np.r_[np.ones(6), 0.98, 0.7, 0.09, 0, np.zeros(5)], (len(y), 1)
            )
            glass_end = np.r_[np.ones(7), np.zeros(8)]
            end = end + (glass_end - end) * screen
            _lower, upper = front if face else rear
            top = smoothstep(upper, 0.996, y)
            end = np.maximum(end, smoothstep(0.965, 0.998, y))
            # A crisp pillar boundary avoids a dissolve between two panes.
            end = np.where(y > 0.625, smoothstep(0.22, 0.65, end), end)
            # Overhead, the pillars are a thin line beside dark glass.
            pillar = np.r_[np.zeros(6), 0.5, np.ones(8)] * screen * (y < 0.975)
            if pickup and not face:
                bed = (x <= cab + 0.005) & (y > rail - 0.022) & (y <= rail + 0.006)
                end = np.where(bed & (z < 0.82), 1, end)
                top = np.where(bed & (z < 0.82), 1, top)
            p = np.stack([(x - 0.5) * L, y * H, z * W / 2 * sign], axis=2)
            across = x.copy()
            middle = edge + direction * (back + 0.45 * post)
            across[:, 7:9] += (middle - across[:, 7:9]) * screen
            uv = np.stack([across, 1 - y], axis=2)
            part = np.dstack([p, uv, end, top, pillar])
            parts.append(part if not face else part[:, -2::-1])
        ring = np.concatenate(parts, axis=1)
        p = ring[:, :, :3]
        # Cap the roof and undertray all the way to the symmetry plane.
        roof = ring[-1:].copy()
        roof[:, :, 2] = 0
        roof[:, :, 1] = H
        roof[:, :, 5:7] = 1
        roof[:, :, 7] = 0
        under = ring[:1].copy()
        under[:, :, 2] = 0
        ring = np.concatenate([under, ring, roof])
        p = ring[:, :, :3]
        dy, dx = np.gradient(p, axis=(0, 1))
        normal = np.cross(dx, dy) * sign
        normal /= np.maximum(np.linalg.norm(normal, axis=2, keepdims=True), 1e-6)
        normal[:, [0, -1], 2] = 0
        normal[-1] = [0, 1, 0]
        # Whatever lies flat above the glass is roof, and only the overhead view has
        # drawn it. An end view would smear a brake light along it.
        # The same goes for a boot lid. The bonnet stays with the front view, whose
        # lamps run up into it.
        across = abs(p[:, :, 2]) / (W / 2)
        above = smoothstep(min(front[1], rear[1]) - 0.02, 0.97, p[:, :, 1] / H)
        if row["body"] in {"sedan", "coupe"}:
            along = p[:, :, 0] / L + 0.5
            lid = smoothstep(0.54, 0.62, p[:, :, 1] / H) * smoothstep(0.05, 0.11, along)
            # Not the shoulder under the side windows, which overhead are glass.
            lid *= 1 - smoothstep(0.2, 0.27, along) * smoothstep(0.7, 0.8, across)
            above = np.where(along < 0.5, np.maximum(above, lid), above)
        flat = smoothstep(0.55, 0.8, normal[:, :, 1]) * above
        # Past the edge of the roof, overhead shows the side windows.
        rim = np.interp(0.955, levels, cabin[:, 0])
        flat *= 1 - smoothstep(rim - 0.07, rim - 0.01, across) * (
            (p[:, :, 1] / H > 0.8) & (p[:, :, 1] / H < 0.975)
        )
        if not pickup:
            flat *= 1 - ring[:, :, 7]
            ring[:, :, 5] = np.maximum(ring[:, :, 5], flat)
            ring[:, :, 6] = np.maximum(ring[:, :, 6], flat)
        ring[:, :, 6] *= 1 - ring[:, :, 7]
        tall = p[:, :, 1] / H
        ring[:, :, 6] *= 1 - smoothstep(rim - 0.13, rim - 0.05, across) * (
            (tall > 0.85) & (tall < 0.985) & (p[:, :, 0] > 0)
        )
        # The foot of the windscreen lies almost flat. From the front it is a line,
        # which would be drawn out over the back of the bonnet.
        cowl = smoothstep(front[0] - 0.09, front[0] - 0.045, tall)
        cowl *= 1 - smoothstep(front[0] + 0.01, front[0] + 0.04, tall)
        cowl *= smoothstep(0.78, 0.9, normal[:, :, 1]) * (p[:, :, 0] > 0)
        ring[:, :, 5] = np.maximum(ring[:, :, 5], cowl)
        ring[:, :, 6] = np.maximum(ring[:, :, 6], cowl)
        # The edge of the roof is lower in the side drawing than the roof is, among the
        # window seals. It takes the paint over them.
        lift = smoothstep(0.45, 0.75, normal[:, :, 1]) * smoothstep(0.84, 0.9, tall)
        lift *= 1 - np.maximum(ring[:, :, 5], ring[:, :, 6])
        strip = np.interp(ring[:, :, 3], np.linspace(0, 1, w), over)
        ring[:, :, 4] += (strip - ring[:, :, 4]) * lift
        mesh.grid(p, ring[:, :, 3:5], 0, ring[:, :, 5], ring[:, :, 6], normal)

    def resize(im, width):
        return cv2.resize(im, (width, 448), interpolation=cv2.INTER_AREA)

    def lay(side, front, rear, top):
        return np.vstack(
            [
                resize(side, 1152),
                np.hstack([resize(front, 576), resize(rear, 576)]),
                resize(top, 1152),
            ]
        )

    pt = pt[rows[0] : rows[-1] + 1]
    atlas = material(lay(rgb, f, b, t), lay(ps, pf, pb, pt).mean(2) / 255)
    plates = [
        plate_place(f_, limits, levels, floor, L, H, W, True, told["plates"][0]),
        plate_place(b_, limits, levels, floor, L, H, W, False, told["plates"][1]),
    ]
    mesh.write(path, (L, H, W), wheels, atlas, plates)
    return mask


def tread_arcs(mask):
    h, w = mask.shape
    circles = []
    for a, b in [(0, w // 2), (w // 2, w)]:
        # Find the continuous dark tread as it reaches the lower edge.
        section = mask[:, a:b]
        xs = np.where(section[-2])[0]
        run = max(np.split(xs, np.where(np.diff(xs) > 1)[0] + 1), key=len)
        if len(run) < 0.027 * w:
            return []
        center = run.mean()
        bottom = h - 1 - section[::-1].argmax(0)
        keep = (
            section.any(0)
            & (bottom < h - 3)
            & (bottom > 0.865 * h)
            & (abs(np.arange(b - a) - center) < w * 0.145)
        )
        xs = np.where(keep)[0]
        for _ in range(3):
            y = bottom[xs]
            if len(y) < 20:
                return []
            cx, cy, c = np.linalg.lstsq(
                np.stack([2 * xs, 2 * y, np.ones_like(y)], 1), xs**2 + y**2, rcond=None
            )[0]
            radius = np.sqrt(c + cx * cx + cy * cy)
            xs = xs[abs(np.hypot(xs - cx, y - cy) - radius) < 4]
        circles.append((a + cx, cy, radius))
    return circles


def complete_tread(rgb, mask):
    # Some side elevations end just above the contact patch. Extend only
    # black rubber, using each lower arc and the last visible tread colour.
    h, w = mask.shape
    circles = tread_arcs(mask)
    if not circles:
        return rgb, mask
    ends = [cy + r for _, cy, r in circles]
    if (
        any(not 0.14 * h < r < 0.4 * h for _, _, r in circles)
        or max(ends) - min(ends) > 0.035 * h
        or max(ends) > 1.075 * h
    ):
        raise ValueError("inconsistent tyre arcs")
    ground = max(h, round(np.mean(ends)))
    rgb = np.pad(rgb, ((0, ground - h), (0, 0), (0, 0)), mode="edge")
    mask = np.pad(mask, ((0, ground - h), (0, 0)))
    yy, xx = np.mgrid[:ground, :w]
    for cx, cy, r in circles:
        band = (yy > h - 0.065 * h) & (abs(xx - cx) < r)
        distance = np.hypot(xx - cx, yy - cy)
        # Ease the measured arc into the common baseline. Switching
        # radius at a fixed row leaves a step on the sides of the tyre.
        blend = np.clip((yy - (h - 0.064 * h)) / (0.06 * h), 0, 1)
        radius = r + (ground - 1 - cy - r) * blend**2 * (3 - 2 * blend)
        mask[band & (distance > radius)] = False
        tread = band & (distance <= radius) & (distance > radius * 0.9)
        missing = tread & ~mask
        mask[tread] = True
        rgb[missing] = np.clip(14 + (0.98 - distance[missing] / r) * 95, 9, 28)[:, None]
    return rgb, mask


def card(row, sheet, path):
    rgba = np.array(Image.open(sheet).convert("RGBA"))
    r, g, b, a = rgba.astype(float).transpose(2, 0, 1)
    foreground = (a > 128) & (g - np.maximum(r, b) < 24)
    labels, _n = nd.label(foreground)
    keep = np.bincount(labels.ravel()) > foreground.size * 0.00035
    keep[0] = False
    foreground = keep[labels]
    known = np.array(Image.open(Path(sheet).with_suffix(".paint.png")).convert("L"))
    ys, xs = np.where(foreground)
    box = np.s_[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    rgb = rgba[box][:, :, :3].copy()
    mask = foreground[box]
    old_height = mask.shape[0]
    rgb, mask = complete_tread(rgb, mask)
    h, w = mask.shape
    rgb_float = rgb.astype(float)
    key = np.minimum(rgb_float[:, :, 0], rgb_float[:, :, 2]) - rgb_float[:, :, 1]
    key[old_height:] = 0
    paint = np.zeros(mask.shape)
    paint[:old_height] = known[box] / 255
    if ((paint > 0.6) & mask).mean() < 0.025:
        raise ValueError("missing magenta panels")
    tone = np.clip(80 + 0.59 * rgb_float[:, :, 0] + 0.22 * rgb_float[:, :, 1], 60, 255)
    # Where paint meets something else, take the magenta out of that something.
    rest = np.where(
        ((paint > 0) & (key > 12))[:, :, None], rgb_float[:, :, 1:2] + 12, rgb_float
    )
    rgb = tone[:, :, None] * paint[:, :, None] + rest * (1 - paint[:, :, None])
    # Dilate interior colours into the transparent border, avoiding a green fringe.
    inside = nd.binary_erosion(mask)
    rgb = rgb[
        tuple(
            nd.distance_transform_edt(
                ~inside, return_indices=True, return_distances=False
            )
        )
    ]
    im = np.dstack([rgb, np.where(mask, 255 - 191 * paint, 0)]).astype("uint8")
    L = int(row["lengthMm"] or 2000)
    H = int(row["heightMm"] or round(L * h / w))
    W = int(row["widthMm"] or 600)
    mesh = Mesh()
    v, u = np.mgrid[0:1:13j, 0:1:22j]
    mesh.grid(
        np.stack(
            [
                (u - 0.5) * L,
                (1 - v) * H,
                85 * np.sin(u * np.pi) * np.sin(v * np.pi),
            ],
            axis=2,
        ),
        np.stack([u, v], axis=2),
        3,
        normals=np.stack(
            [-0.14 * np.cos(u * np.pi), 0.21 * np.cos(v * np.pi), np.ones_like(v)],
            axis=2,
        ),
    )
    mesh.write(path, (L, H, W), [], im)
    return mask
