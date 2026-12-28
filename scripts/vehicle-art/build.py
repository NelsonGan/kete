# Run from the repository root with uv run scripts/vehicle-art/build.py
# /// script
# dependencies = ["numpy", "pillow", "scipy"]
# ///
import json
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image, ImageColor, ImageDraw, ImageFilter
from scipy import ndimage

SOURCE = Path(__file__).parent / 'source'
OUT = Path('apps/mobile/assets/vehicles')
WORK = Path('/tmp/kete-research/art-work')
PAINTS = dict(
    white='FFFFFF',
    silver='C9CED6',
    graphite='5A616B',
    black='22262C',
    red='D92B2B',
    blue='2F6BD8',
    orange='F47A2A',
    yellow='FFC21A',
    green='1F7A4D',
    brown='7A5A42',
)
BIKES = {'kapcai', 'scooter', 'sport'}
LANCZOS = Image.Resampling.LANCZOS


def fit(image, width):
    return image.resize((width, round(width * image.height / image.width)), LANCZOS)


def cutout(name):
    image = Image.open(SOURCE / f'{name}.webp').convert('RGBA')
    # Reject isolated flecks while retaining antialiasing on spokes and mirrors.
    if name in BIKES:
        data = np.array(image)
        data[:, :, 1] = np.minimum(data[:, :, 1], np.maximum(data[:, :, 0], data[:, :, 2]))
        image = Image.fromarray(data)
    alpha = np.asarray(image.getchannel('A'))
    labels, _ = ndimage.label(alpha > 60)
    main = np.bincount(labels.ravel())[1:].argmax() + 1
    edge = ndimage.maximum_filter(labels == main, 5)
    image.putalpha(Image.fromarray(np.where(edge, alpha, 0)))
    return fit(image.crop(image.getbbox()), 980)


def ramp(x, low, high):
    return np.clip((x - low) / (high - low), 0, 1)


def mask_image(mask):
    return Image.fromarray(np.round(mask * 255).astype('uint8'))


def crossover(image):
    # Recover the EV's neutral base from its warm clearcoat, keeping the black roof.
    rgb = np.asarray(image, dtype=float)[:, :, :3]
    r, g, b = rgb.transpose(2, 0, 1)
    mask = ramp(g - b, 10, 65) * ramp(r - b, 18, 90)
    mask[:105] = 0
    mask[156:172, 15:109] = 0
    brightness = np.clip(0.48 * r + 0.46 * g + 0.06 * b + 18, 0, 255)
    neutral = rgb + ramp(r - b, 0, 32)[:, :, None] * (brightness[:, :, None] - rgb)
    neutral[156:172, 15:109] = rgb[156:172, 15:109]
    base = Image.fromarray(neutral.astype('uint8'))
    base.putalpha(image.getchannel('A'))
    return base, mask_image(mask)


def tint(base, mask, paint):
    if paint == 'white':
        return base
    colour = np.array(ImageColor.getrgb('#' + PAINTS[paint])) / 255
    rgb = np.asarray(base, dtype=np.float32)[:, :, :3]
    # Clearcoat reflects white softboxes even on the darkest paint.
    light = rgb.mean(axis=2, keepdims=True)
    reflection = 0.34 * ramp(light, 215, 255) ** 2
    painted = rgb * (colour + (1 - colour) * reflection)
    result = Image.composite(Image.fromarray(painted.astype('uint8')), base.convert('RGB'), mask)
    result.putalpha(base.getchannel('A'))
    return result


def export(image, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    quality = 65 if image.height > 1000 else 85
    for _ in range(7):
        buf = BytesIO()
        image.save(buf, 'WEBP', quality=quality, method=5)
        size = buf.tell()
        if 25000 <= size <= 45000:
            break
        adjusted = min(98, quality + 4) if size < 25000 else max(35, quality - 8)
        if adjusted == quality:
            break
        quality = adjusted
    path.write_bytes(buf.getvalue())


# Coordinates use a 980px inspection copy, before trimming the board's padding.
# Rear and front hub centres, mean tyre radius, handle centres and headlamp outline.
WHEELS = {
    'hatch': (160, 804, 84),
    'sedan': (198, 805, 78),
    'suv': (191, 811, 82),
    'mpv': (173, 832, 76),
    'pickup': (197, 825, 84),
    'crossover': (169, 819, 89),
    'kapcai': (194, 835, 146),
    'sport': (182, 835, 149),
    'scooter': (177, 845, 139),
}
HANDLES = {
    'hatch': [(231, 170), (471, 177)],
    'sedan': [(273, 145), (508, 153)],
    'suv': [(280, 161), (510, 164)],
    'mpv': [(494, 178), (579, 179)],
    'pickup': [(355, 141), (543, 145)],
    'crossover': [(254, 176), (488, 182)],
}
LAMPS = {
    'hatch': [(854, 181), (960, 195), (965, 215), (891, 210)],
    'sedan': [(857, 153), (966, 167), (966, 187), (897, 185)],
    'suv': [(875, 160), (964, 166), (966, 193), (904, 189)],
    'mpv': [(876, 177), (966, 184), (970, 209), (910, 206)],
    'pickup': [(866, 138), (962, 146), (966, 169), (902, 165)],
    'crossover': [(873, 185), (961, 188), (967, 202), (887, 201)],
}


# Restrict white selection to fairings so polished metal and brake discs stay neutral.
PANELS = {
    'kapcai': [
        [(96, 196), (337, 221), (455, 350), (311, 351), (102, 239), (102, 228), (121, 227)],
        [
            (643, 78),
            (698, 66),
            (768, 123),
            (711, 103),
            (739, 147),
            (759, 160),
            (671, 182),
            (655, 137),
            (687, 134),
            (684, 116),
            (645, 101),
        ],
        [
            (687, 168),
            (853, 217),
            (827, 261),
            (678, 393),
            (681, 519),
            (609, 368),
            (617, 278),
            (724, 223),
        ],
        [(732, 308), (754, 301), (773, 366), (729, 361)],
        [(765, 274), (878, 254), (950, 320), (820, 375), (806, 370)],
    ],
    'sport': [
        [(75, 159), (187, 171), (341, 225), (344, 272), (220, 266), (115, 191)],
        [
            (428, 185),
            (550, 90),
            (615, 115),
            (610, 131),
            (646, 140),
            (670, 171),
            (652, 182),
            (780, 148),
            (748, 93),
            (862, 133),
            (873, 151),
            (884, 203),
            (788, 153),
            (841, 228),
            (764, 264),
            (665, 368),
            (677, 500),
            (404, 500),
            (430, 477),
            (459, 475),
            (463, 471),
            (512, 465),
            (596, 404),
            (531, 318),
            (586, 245),
            (548, 231),
            (452, 251),
        ],
        [(678, 405), (723, 267), (743, 282), (777, 334)],
        [(778, 278), (883, 229), (940, 303), (846, 319), (837, 380), (831, 382)],
    ],
    'scooter': [
        [
            (54, 125),
            (353, 201),
            (489, 388),
            (309, 369),
            (76, 247),
            (86, 231),
            (129, 246),
            (99, 202),
            (55, 190),
        ],
        [
            (677, 107),
            (699, 87),
            (723, 111),
            (752, 148),
            (767, 153),
            (760, 161),
            (859, 174),
            (858, 261),
            (778, 297),
            (763, 312),
            (785, 351),
            (738, 384),
            (707, 448),
            (705, 528),
            (470, 472),
            (469, 442),
            (643, 442),
            (636, 184),
            (675, 145),
            (714, 144),
        ],
        [(779, 295), (880, 240), (952, 329), (827, 376), (817, 370)],
    ],
}


def paint_mask(name, image, board_mask):
    rgb = np.asarray(image, dtype=float)[:, :, :3]
    if board_mask is None:
        mask = mask_image(ramp(rgb.min(axis=2), 135, 165))
        # Bridge fine door seams without picking up bright window reflections.
        if name not in BIKES:
            mask = mask.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
    else:
        mask = board_mask.copy()
    mark = ImageDraw.Draw(mask)
    if name in HANDLES:
        for x, y in HANDLES[name]:
            mark.rounded_rectangle((x - 30, y - 6, x + 30, y + 6), radius=6, fill=255)
        mark.polygon(LAMPS[name], fill=0)
        rear, front, radius = WHEELS[name]
        for x in (rear, front):
            y = image.height - radius
            r = radius + 3
            mark.ellipse((x - r, y - r, x + r, y + r), fill=0)
    if name in PANELS:
        mask = mask_image(ramp(rgb.min(axis=2), 84, 128))
        region = Image.new('L', image.size)
        for polygon in PANELS[name]:
            ImageDraw.Draw(region).polygon(polygon, fill=255)
        mask = Image.composite(mask, Image.new('L', image.size), region)
    if name == 'suv':
        mark.rectangle((100, 0, 570, 14), fill=0)
    if name == 'pickup':
        mark.rectangle((25, 90, 290, 110), fill=0)
    if name == 'top':
        for x in (39, 381):
            for y in (391, 552):
                mark.ellipse((x - 4, y - 22, x + 4, y + 22), fill=0)
    return mask.filter(ImageFilter.GaussianBlur(0.72))


def load_body(name):
    originals = {'hatch': 'side', 'top': 'top', 'crossover': 'ev', 'hatch-foam': 'foam'}
    mask = None
    if name in originals:
        key = originals[name]
        base = Image.open(SOURCE / f'art-{key}.webp').convert('RGBA')
        if name in ('hatch', 'top'):
            mask = Image.open(SOURCE / f'm-{key}.webp').getchannel('A').resize(base.size, LANCZOS)
        if name == 'crossover':
            base, mask = crossover(base)
    else:
        base = cutout(name)
    mask = paint_mask(name, base, mask)
    bounds = base.getchannel('A').point(lambda v: 255 if v > 65 else 0).getbbox()
    base, mask = base.crop(bounds), mask.crop(bounds)
    if name in WHEELS or name == 'hatch-foam':
        rear, front, radius = WHEELS.get(name, (139, 734, 78))
        # A fraction of a pixel of tilt becomes a visible gap on the dial.
        alpha = np.asarray(base.getchannel('A'))
        bottoms = [
            np.where(alpha[:, x - radius : x + radius] > 100)[0].max() + 1 for x in (rear, front)
        ]
        delta = (bottoms[1] - bottoms[0]) / (front - rear)
        height = max(bottoms)
        transform = (1, 0, 0, delta, 1, bottoms[0] - height - delta * (rear - bounds[0]))

        def level(im):
            return im.transform(
                (im.width, int(height)), Image.Transform.AFFINE, transform, Image.Resampling.BICUBIC
            )

        base, mask = level(base), level(mask)
    width = 760 if name in BIKES else 980
    result = fit(base, width)
    # Suppress near-opaque noise from the renders. Preserve antialiased edges.
    alpha = np.asarray(result.getchannel('A'), dtype=float)
    steps = 15 if name == 'top' else 31
    result.putalpha(mask_image(np.round(ramp(alpha, 6, 249) * steps) / steps))
    size = dict(width=width, height=result.height)
    if name in WHEELS or name == 'hatch-foam':
        size.update(
            rearX=round((rear - bounds[0]) / base.width, 5),
            frontX=round((front - bounds[0]) / base.width, 5),
            radius=round(radius / base.width, 5),
        )
    return result, mask.resize(result.size, LANCZOS), size


def sheets():
    WORK.mkdir(parents=True, exist_ok=True)
    names = [*WHEELS, 'top']
    for theme, background in [('yellow', '#FFCB05'), ('dark', '#1B1F25'), ('grey', '#EDEFF2')]:
        sheet = Image.new(
            'RGB', (330 * 5, 2 * sum(230 if n in BIKES else 165 for n in names) + 170), background
        )
        y = 0
        for name in names:
            height = 230 if name in BIKES else 165
            for i, paint in enumerate(PAINTS):
                im = fit(Image.open(OUT / name / f'{paint}.webp'), 76 if name == 'top' else 314)
                sheet.paste(
                    im,
                    (
                        330 * (i % 5) + (330 - im.width) // 2,
                        y + height * (1 + i // 5) - im.height - 7,
                    ),
                    im,
                )
            y += height * 2
        foam = fit(Image.open(OUT / 'hatch-foam.webp'), 314)
        sheet.paste(foam, (8, y + 8), foam)
        sheet.save(WORK / f'sheet-{theme}.png')


def build(name):
    base, mask, size = load_body(name)
    if name == 'hatch-foam':
        export(base, OUT / 'hatch-foam.webp')
    else:
        for paint in PAINTS:
            export(tint(base, mask, paint), OUT / name / f'{paint}.webp')
    return size


if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor

    names = [*WHEELS, 'top', 'hatch-foam']
    with ProcessPoolExecutor(max_workers=4) as pool:
        sizes = dict(zip(names, pool.map(build, names)))
    (OUT / 'sizes.json').write_text(json.dumps(sizes, indent=2) + '\n')
    sheets()
