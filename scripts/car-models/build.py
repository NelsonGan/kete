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



def glass(image):
    h, w = image.shape[:2]
    dark = image[:, w // 3 : 2 * w // 3].mean((1, 2)) < 125
    idx = np.where(dark[: int(h * 0.44)])[0]
    if len(idx) < h * 0.06:
        raise ValueError("end glass not found")
    # A tall grille or the line of the bonnet is dark too, further down.
    foot = max(np.split(idx, np.flatnonzero(np.diff(idx) > h * 0.012) + 1), key=len)[-1]
    return 1 - foot / h, np.clip(1 - idx[0] / h, 0.90, 0.97)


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
    def __init__(self, overhang=0):
        self.overhang = overhang
        self.vertices = []
        self.indices = []

    def grid(self, p, uv, kind=0, end=0, top=0, normals=None, gap=None):
        """Rows of points joined up. `gap` says which of its cells stay open."""
        if self.overhang:
            p = p + [self.overhang / 2, 0, 0]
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
            if i and j and not (gap is not None and gap[j - 1, i - 1]):
                k = start + j * w + i
                self.indices.extend([k - w - 1, k - w, k, k, k - 1, k - w - 1])

    # A motorcycle is made of these. Each takes its colour straight from its picture.
    def points(self, p, uv, normals):
        start = len(self.vertices)
        for xyz, st, n in zip(p, uv, normals):
            self.vertices.append(
                struct.pack(
                    "<3h3bB2H2B",
                    *np.rint(10 * xyz).astype(int),
                    *np.rint(127 * n).astype(int),
                    3,
                    *np.rint(65535 * np.clip(st, 0, 1)).astype(int),
                    0,
                    0,
                )
            )
        return start

    def free(self, p, uv, normals, triangles, front):
        start = self.points(p, uv, normals)
        self.indices.extend((start + triangles[:, :: 1 if front else -1]).ravel())

    def sheet(self, p, uv, normals):
        h, w = p.shape[:2]
        start = self.points(*(np.reshape(v, (h * w, -1)) for v in (p, uv, normals)))
        for j, i in np.ndindex(h - 1, w - 1):
            k = start + j * w + i
            self.indices.extend([k, k + 1, k + w, k + 1, k + w + 1, k + w])

    def wall(self, rows, uv, normals, seen, folded):
        """From the edge of a face, by way of a fold where there is one, to its back."""
        n = len(normals)
        used = np.flatnonzero(seen[:-1] | seen[1:])
        if not len(used):
            return
        keep = np.unique(np.concatenate([used, used + 1]))
        fold = np.zeros(n, bool)
        for i in used:
            if folded[i] or folded[i + 1]:
                fold[[i, i + 1]] = True
        at = np.full((3, n), -1)
        order = []
        for row, some in enumerate((keep, np.flatnonzero(fold), keep)):
            at[row, some] = np.arange(len(some)) + len(order)
            order += [(row, i) for i in some]
        start = self.points(
            [rows[row][i] for row, i in order],
            [uv[row][i] for row, i in order],
            [normals[i] for _, i in order],
        )
        for i in used:
            bands = ((0, 1), (1, 2)) if fold[i] and fold[i + 1] else ((0, 2),)
            for above, below in bands:
                a, b = start + at[above, i], start + at[above, i + 1]
                c, d = start + at[below, i], start + at[below, i + 1]
                self.indices.extend([a, b, c, b, d, c])

    def write(self, path, dims, wheels, atlas, plates, cycle=False):
        header = struct.pack(
            "<4sBB5H8H",
            b"KCAR",
            1,
            int(cycle),
            len(self.vertices),
            len(self.indices),
            *dims,
            *np.rint(wheels).astype(int).flatten(),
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
            if tex.stat().st_size + len(blob) < (300000 if cycle else 260000):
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


def spare_wheel(mesh, spec, overhang, axle, L, H, W):
    """Revolve a cover or a tyre about the tailgate normal. The exposed face takes
    its spoke pattern straight from the rear wheel in the side drawing."""
    across, height = spec["at"]
    r, deep, cover = spec["r"], spec["deep"], spec["cover"]
    angle = np.linspace(0, 2 * np.pi, 33)
    up, right = np.sin(angle), np.cos(angle)
    bare = cover == "tyre"
    if bare:
        # Radius, depth from the outer face and how far the normal faces back.
        profile = [(0, .09, 8), (.55, .06, 8), (.66, .02, 5), (.85, 0, 3),
                   (.97, .06, .6), (1, .16, 0), (1, .88, 0), (.94, 1, -1), (0, 1, -8)]
    else:
        profile = [(0, 0, 8), (.75, 0, 8), (.86, .025, 4), (.92, .025, 4),
                   (.98, .07, 1), (1, .14, 0), (1, .82, 0), (1, .89, 0), (.95, 1, -1), (0, 1, -8)]
    radius, depth, face = np.array(profile).T[:, :, None]
    y, z = radius * up, radius * right
    x = -L / 2 - overhang + depth * (deep + 20) + 0 * y
    p = np.stack([x, height * H / 100 + r * y, across * W / 200 + r * z], axis=2)
    n = np.stack([-face + 0 * y, y, z], axis=2)
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    if bare:
        hub, tyre = axle
        sample = np.minimum(radius, .92) * tyre
        sample[-1] = .92 * tyre
        uv = np.stack([(hub + sample * right) / L, (1 - (tyre + sample * up) / H) / 3], axis=2)
        mesh.grid(p, uv, 3, normals=n)
    else:
        if cover not in ("black", "paint"):
            raise ValueError("unknown spare cover")
        # A narrow joint where the cover clips onto the tyre.
        dark = np.broadcast_to((depth > .85) | (cover == "black"), x.shape)
        mesh.grid(p, np.zeros((*x.shape, 2)), 4, dark, normals=n)


def rear_wing(mesh, spec, deck, L, H):
    """A swept blade with rounded tips and two raked feet sunk into the boot."""
    x, y = spec["at"]
    x, y = (x / 100 - .5) * L, y / 100 * H
    half, chord = spec["span"] / 2, spec["chord"]

    def solid(rows):
        p = np.array(rows, float)
        mesh.grid(p, np.zeros((*p.shape[:2], 2)), 4, float(spec.get("black", False)))

    # Section runs along the underside to the leading edge and back over the top.
    section = np.array([[-.5, 1], [-.45, -7], [.25, -24], [.48, -17], [.5, -5],
                        [.43, 5], [-.37, 26], [-.5, 23], [-.5, 1]])
    blade = []
    for t, scale in [(-1, 0), (-.99, .8), (-.92, 1), (0, 1), (.92, 1), (.99, .8), (1, 0)]:
        blade.append([[x + chord * (a * scale + .22 * t**2), y + b * scale - 23 * t**2, t * half]
                      for a, b in section])
    solid(blade)
    for z in (-spec["posts"] / 2, spec["posts"] / 2):
        foot = deck * H / 100 - 80
        solid([[[x + dx + a * chord * width, h, z + b * width * 125]
                for a, b in [(-1, -1), (-1, 1), (1, 1), (1, -1), (-1, -1)]]
               for h, dx, width in [(foot, 100, .37), (y - 45, 36, .18), (y - 10, 32, .32)]])


def wheel_flare(mesh, spec, x, r, floor, W, sign):
    """A brow over the round wheel well. Flatten its crown and carry the dark
    liner out into the two corners above the tyre."""
    lip, out = spec["lip"], spec["out"]
    a = np.linspace(0, np.pi, 17)
    dx, dy = np.cos(a), np.sin(a)
    scale = 1 + spec["square"] * ((dx**6 + dy**6) ** (-1 / 6) - 1)
    dx, dy = np.r_[1, dx * scale, -1], np.r_[0, dy * scale, 0]
    # From the liner across the lip, then over the bevel and into the body.
    radius = 1.09 * r + lip * np.array([0, 0, .72, .94, 1, 1])[:, None]
    z = W / 2 - out * np.array([1.6, 0, 0, .08, .24, 2])[:, None]
    y = r + radius * dy
    y[:, [0, -1]] = floor
    p = np.stack([x + radius * dx, np.maximum(y, floor), sign * z + 0 * y], axis=2)
    normals = np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1)) * sign
    normals /= np.maximum(np.linalg.norm(normals, axis=2, keepdims=True), 1e-6)
    black = spec.get("black", False)
    dark = np.zeros_like(y) + (black is True)
    if black == "edge":
        dark[:2] = 1
    mesh.grid(p, np.zeros((*y.shape, 2)), 4, dark, normals=normals)
    # A squared opening still frames a round tyre.
    p[0, :, 2] = sign * (W / 2 - out + 3)
    inner = p[0].copy()
    inner[:, 0] = x + r * np.r_[1, np.cos(a), -1]
    inner[1:-1, 1] = np.maximum(floor, r + r * np.sin(a))
    mesh.grid(np.array([inner, p[0]]), np.zeros((2, len(dx), 2)), 2)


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
        # Paint that starts further down is the body under a black roof.
        near = starts < h * 0.05
        starts, ends = starts[near], ends[near]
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


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def load_bed(mesh, edge, cab, rail, top, sign):
    """A pickup's open bed inside the edge of its body: rails, walls and a ribbed floor.

    `edge` runs along the top of the body from the middle of the tailgate to the cab
    and on to its door. `top` is as high as the tyres come.
    """
    up = np.array([0, 1, 0])
    front = cab - 12
    floor = rail - np.clip(rail - top - 30, 200, 480)

    def lay(p, normals, dark):
        p = np.array(p, float)
        p[..., 2] *= sign
        normals = np.broadcast_to(np.array(normals, float), p.shape).copy()
        normals[..., 2] *= sign
        normals /= np.maximum(np.linalg.norm(normals, axis=2, keepdims=True), 1e-6)
        mesh.grid(p, np.zeros((*p.shape[:2], 2)), 4, float(dark), 0, normals)

    # Straight out from the edge, wherever along it.
    run = np.gradient(edge, axis=0)
    way = np.c_[-run[:, 2], np.zeros(len(edge)), run[:, 0]]
    way /= np.maximum(np.linalg.norm(way, axis=1, keepdims=True), 1e-6)
    way[0] = [-1, 0, 0]
    level = edge * [1, 0, 1] + rail * up
    # The rail: off the body, over a soft edge and level to the opening.
    lip, inner = level - 14 * way, level - 70 * way
    # Round a tight corner the opening may not turn back on itself.
    most = inner[:, 2].argmax()
    inner[:, 0] = np.maximum.accumulate(inner[:, 0])
    inner[: most + 1, 2] = np.maximum.accumulate(np.maximum(inner[: most + 1, 2], 0))
    lay([edge, lip, inner], [way + up, np.tile(up, (len(edge), 1)), np.tile(up, (len(edge), 1))], False)
    # Its walls follow the rail as far as the cab, and turn across in front of it.
    side = inner[:, 0] < front
    corner = [front, rail, np.interp(front, inner[:, 0], inner[:, 2])]
    round_ = np.vstack([inner[side], corner])
    facing = np.vstack([-way[side], [0, 0, -1]]) + 0.2 * up
    lay([round_, round_ * [1, 0, 1] + floor * up], [facing, facing], True)
    wide = corner[2]
    lay([[[front, rail, 0], corner], [[front, floor, 0], [front, floor, wide]]], [-1, 0.2, 0], True)
    lay([[[front, rail, 0], corner], [[cab + 20, rail, 0], [cab + 20, rail, wide]]], up, False)
    back = lambda z: float(np.interp(z, round_[:, 2], round_[:, 0]))
    ribs = np.linspace(0, wide, 6)
    for a, b in zip(ribs, ribs[1:]):
        step = (b - a) / 4
        for z0, z1, y0, y1, lean in ((a, a + step, 14, 14, 0), (a + step, a + 1.4 * step, 14, 0, 1), (a + 1.4 * step, b - 0.4 * step, 0, 0, 0), (b - 0.4 * step, b, 0, 14, -1)):
            lay([[[back(z0), floor + y0, z0], [front, floor + y0, z0]], [[back(z1), floor + y1, z1], [front, floor + y1, z1]]], [0, 1, 1.6 * lean], True)


# Where in the picture the colour of an open car's seats is kept.
SWATCH = (0.36, 5 / 6)


def rail_start(limits, levels, rail):
    """How far from the tail an open car's cockpit begins, as a share of its length."""
    return float(np.interp(rail, levels, limits[:, 0]))


def shut(shape, opened, limits, levels):
    """The part of a side view that an open car does not have: its roof and the side
    windows, as far as the back of the windscreen pillar."""
    h, w = shape
    high = 1 - np.arange(h)[:, None] / h
    x = np.arange(w)[None] / w
    belt = np.interp(x * 100, *np.transpose(opened["belt"])) / 100
    glass = np.interp(high, levels, limits[:, 1]) - 0.045
    return (high > belt + 0.01) & (x > rail_start(limits, levels, opened["rail"] / 100)) & (x < glass) | (high > 0.965)


def cockpit(mesh, edge, header, spec, L, H, sign, swatch):
    """What is inside an open car: the roof folded behind the seats, a dark tub with the
    dashboard at its front, a seat with its hoop, and the frame over the windscreen.

    `edge` runs along the top of the body from the middle of the tail to the windscreen
    pillar, and `header` along the top of the glass out to that pillar.
    """
    at = lambda share: (share / 100 - 0.5) * L
    hood, dash = at(spec["hood"]), at(spec["dash"])

    def lay(p, dark=1.0, kind=4, uv=None):
        p = np.array(p, float)
        p[..., 2] *= sign
        dy, dx = np.gradient(p, axis=(0, 1))
        normals = np.cross(dx, dy)
        normals *= np.where(normals[..., 1:2] < 0, -1, 1)
        normals /= np.maximum(np.linalg.norm(normals, axis=2, keepdims=True), 1e-6)
        uv = np.zeros((*p.shape[:2], 2)) + (0 if uv is None else uv)
        mesh.grid(p, uv, kind, dark, 0, normals)

    # Across the car at every point of the edge, and wherever the floor changes height.
    along = np.maximum.accumulate(edge[:, 0])
    steps = [hood - 1, hood + 1, dash - 90, dash, dash + 60]
    more = [x for x in steps if along[0] < x < along[-1]]
    rows = np.array(
        [*edge, *[[x, *(np.interp(x, along, edge[:, i]) for i in (1, 2))] for x in more]]
    )
    rows = rows[np.argsort(np.maximum(rows[:, 0], along[0]), kind="stable")]
    out = []
    for x, y, z in rows:
        if x < hood:
            floor = y + 14
        else:
            floor = np.interp(x, [dash - 90, dash, dash + 60], [0.36 * H, y - 60, y + 4])
        lip = max(z - 45, 0)
        out.append([[x, floor, lip * t] for t in (0, 0.5, 0.94, 1)] + [[x, y + 5, lip], [x, y, z]])
    lay(out)

    # A seat: a cushioned back that narrows into its headrest.
    middle, turn = spec["seat"][1] / 100, np.linspace(0, 2 * np.pi, 15)
    high = np.array([0.36, 0.5, 0.66, 0.73, 0.79, 0.84, 0.885, 0.91, 0.915]) * H
    wide = np.array([225, 240, 235, 205, 150, 128, 118, 80, 0])
    deep = np.array([85, 80, 70, 62, 52, 48, 44, 28, 0])
    round_ = lambda v: np.sign(v) * abs(v) ** 0.62
    centre = middle * edge[:, 2].max()
    lean = at(spec["seat"][0]) - 0.2 * (high - high[0])
    lay(
        np.stack(
            [
                lean[:, None] + deep[:, None] * round_(np.cos(turn)),
                np.repeat(high[:, None], len(turn), 1),
                centre + wide[:, None] * round_(np.sin(turn)),
            ],
            axis=2,
        ),
        0,
        3,
        swatch,
    )

    def tube(path, thick, across):
        """A bar along a path. `across` is the way its first side faces."""
        path = np.array(path, float)
        run = np.gradient(path, axis=0)
        run /= np.maximum(np.linalg.norm(run, axis=1, keepdims=True), 1e-6)
        second = np.cross(run, across)
        a = np.linspace(0, 2 * np.pi, 7)[None, :, None]
        lay(path[:, None] + thick * (np.cos(a) * np.array(across) + np.sin(a) * second[:, None]))

    arch = np.linspace(0, np.pi, 11)
    hoop = at(spec["seat"][0]) - 0.2 * 0.5 * H - 75
    foot = np.interp(hoop, along, edge[:, 1])
    tube(
        np.c_[
            np.full(11, hoop),
            foot + (spec["hoop"] / 100 * H - foot) * np.sin(arch) ** 0.5,
            centre - 165 * np.cos(arch),
        ],
        20,
        [1, 0, 0],
    )
    tube(header, 17, [1, 0, 0])
    # Malaysian cars are driven from the right, which is the side with a positive z.
    if sign > 0:
        ring = np.linspace(0, 2 * np.pi, 15)
        tube(
            np.c_[
                dash - 130 - 60 * np.cos(ring),
                0.715 * H + 165 * np.cos(ring),
                centre + 178 * np.sin(ring),
            ],
            13,
            [0.94, 0.34, 0],
        )


def build(row, sheet, path):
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
    L, W, H = told["size"]
    if abs(w / h * H / L - 1) > 0.21:
        raise ValueError("side proportions")
    floor, axles = calibrate(rgb, mask, L, H)
    # The sheet runs bumper to bumper. Centre the finished car including its spare.
    overhang = told.get("overhang", 0)
    flare = told.get("flare")
    mesh = Mesh(overhang)
    wheels = []
    for x, r in axles:
        tyre = round(0.61 * r)
        wheels.append((x + overhang, r, r, tyre))
        for sign in [-1, 1]:
            wheel(mesh, x, r, tyre, L, H, W, sign, floor)
            if flare:
                wheel_flare(mesh, flare, x - L / 2, r, floor * H, W, sign)
    if "spare" in told:
        spare_wheel(mesh, told["spare"], overhang, axles[0], L, H, W)
    if "wing" in told:
        rear_wing(mesh, told["wing"], told["deck"], L, H)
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
            np.r_[levels, rail + np.array([-0.022, -0.004, 0.002, 0.006, 0.019, 0.021, 0.034])]
        )
    opened = told.get("open")
    if opened:
        # Everything over the doors comes off at this height but the windscreen.
        rail = opened["rail"] / 100
        levels = np.unique(np.r_[levels, rail - 0.001, rail])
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
    # On an upright tail the round corner below the glass squares off on its way up to it.
    # All at once it leaves a ledge, which cuts the lamps in two.
    square = [screen for _, _, screen in joins]
    if told.get("rear", {}).get("rows"):
        foot = told["rear"]["rows"][0][0] / 100
        below, at = np.interp([foot - 0.1, foot], levels, limits[:, 0])
        if at - below < 0.02:
            square[0] = np.maximum(square[0], smoothstep(foot - 0.06, foot + 0.02, levels))
    if pickup:
        # The back of the cab has its glass well clear of the bed.
        joins[0][2][levels < rail + 0.02] = 0
        square[0] = joins[0][2]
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
            shaped = square[face][:, None]
            # Round the glass to where it ends, then across the pillar, which takes its
            # colour from the middle of itself in the side drawing.
            turn = np.array([0, 0.36, 0.62, 0.79, 0.9, 0.97, 1])
            bow = np.array([0, 0.03, 0.12, 0.27, 0.48, 0.77, 1])
            side = np.array([0.02, 0.93, 1])
            post = posts[:, face, None]
            spread = np.c_[turn * out, out + side * (1 - out)]
            depth = np.c_[bow * back, back + np.array([0.02, 0.75, 1]) * post]
            q = q + (spread - q) * screen
            x = edge + direction * (rad * qx + (depth - rad * qx) * shaped)
            rad = x[:, -1:] * direction - edge * direction
            x = np.c_[x, x[:, -1:] + (midx - x[:, -1:]) * np.linspace(0.18, 1, 5)]
            z = np.c_[q, np.ones((len(levels), 5))]
            y = np.broadcast_to(levels[:, None], x.shape).copy()
            # Blend end outlines into a common cabin width at the B pillar.
            blend = np.clip(abs(x - edge) / np.maximum(span, 0.001), 0, 1)
            width = half * (1 - blend) + cabin * blend
            width -= 0.022 * (1 - smoothstep(floor, 0.27, y))
            width *= np.where(y > 0.95, np.sqrt(np.clip((1 - y) / 0.05, 0, 1)), 1)
            if flare:
                # The doors stand in from the flares. The bumpers beyond the wheels do not.
                hub, r = axles[face]
                bumper = (direction * (hub - x * L) > r) & (y < flare.get("bumper", 0) / 100)
                width = np.minimum(width, 1 - 2 * flare["out"] * np.where(bumper, 0.3, 1) / W)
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
        # The rows close in on one point on top, too near each other to tell a slope by.
        crest = smoothstep(0.975, 0.993, p[:, :, 1:2] / H)
        normal += ([0, 1, 0] - normal) * crest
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
        # Below the top of a side window it is glass, however round the cabin is. What
        # lies flat beside it is the roof all the same.
        glazed = np.interp(p[:, :, 0] / L + 0.5, np.linspace(0, 1, 101), told["windows"]) / 100
        clear = smoothstep(glazed - 0.004, glazed + 0.01, p[:, :, 1] / H)
        clear = np.maximum(clear, smoothstep(0.72, 0.86, normal[:, :, 1]))
        flat *= clear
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
        lift = smoothstep(0.45, 0.75, normal[:, :, 1]) * smoothstep(0.84, 0.9, tall) * clear
        lift *= 1 - np.maximum(ring[:, :, 5], ring[:, :, 6])
        strip = np.interp(ring[:, :, 3], np.linspace(0, 1, w), over)
        ring[:, :, 4] += (strip - ring[:, :, 4]) * lift
        gap = None
        if opened:
            belt = np.interp(p[:, :, 0] / L * 100 + 50, *np.transpose(opened["belt"])) / 100
            last = np.searchsorted(levels, rail) + 1
            # The front part of the ring runs from the doors round to the middle of the
            # nose. The windscreen is from the pillar on.
            pillar = p.shape[1] - 10
            low = np.arange(len(p))[:, None] <= last
            body = low & (np.arange(p.shape[1]) < pillar)
            sunk = body & (tall > belt)
            p[:, :, 1] = np.where(sunk, belt * H, p[:, :, 1])
            # The tops of the doors are paint, whatever stands there on a closed car.
            ring[:, :, 4] = np.where(sunk, 1 - belt + 0.045, ring[:, :, 4])
            for i in (5, 6):
                ring[:, :, i] = np.where(sunk & (p[:, :, 0] > (rail_start(limits, levels, rail) - 0.5) * L), 0, ring[:, :, i])
            normal = np.where(sunk[..., None], [0, 1, 0], normal)
            gap = np.zeros((len(p) - 1, p.shape[1] - 1), bool)
            gap[last:, : pillar] = True
            top_row = np.searchsorted(levels, 0.951)
            gap[top_row:] = True
            cockpit(
                mesh,
                p[last, : pillar + 1] * [1, 1, sign],
                p[top_row, pillar:] * [1, 1, sign],
                opened,
                L,
                H,
                sign,
                SWATCH,
            )
        if pickup:
            # From the body up to the cab there is nothing but the bed.
            gap = np.zeros((len(p) - 1, p.shape[1] - 1), bool)
            under = np.searchsorted(levels, rail)
            rear_half = parts[0].shape[1]
            behind = p[under, : rear_half - 1, 0] < (cab - 0.5) * L
            gap[under, : rear_half - 1] = behind
            # As far as the cab's own points start, or a sliver stays open beside it.
            reach = p[under, :, 0] <= p[under + 1, rear_half, 0] + 1
            reach[1:] |= reach[:-1]
            edge = p[under, reach] * [1, 1, sign]
            tyres = 2 * max(r for _, r in axles)
            load_bed(mesh, edge, (cab - 0.5) * L, levels[under] * H, tyres, sign)
        mesh.grid(p, ring[:, :, 3:5], 0, ring[:, :, 5], ring[:, :, 6], normal, gap)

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
    if opened:
        # Under the roof that is not there, overhead has room for the colour of the seats.
        y, x = int(SWATCH[1] * len(atlas)), int(SWATCH[0] * atlas.shape[1])
        atlas[y - 14 : y + 15, x - 14 : x + 15] = (74, 76, 80, 255)
        mask = mask & ~shut(mask.shape, opened, limits, levels)
    plates = [
        plate_place(f_, limits, levels, floor, L, H, W, True, told["plates"][0]),
        plate_place(b_, limits, levels, floor, L, H, W, False, told["plates"][1]),
    ]
    if overhang:
        plates = [(x + overhang / 2, y, lean) for x, y, lean in plates]
    mesh.write(path, (L + overhang, H, W), wheels, atlas, plates)
    return mask
