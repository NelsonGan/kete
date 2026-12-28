# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "pillow", "scipy", "opencv-python-headless", "playwright"]
# ///
"""Draws every body type in every paint, a car from above and one in snow foam.

    uv run scripts/vehicle-art/build.py && node apps/mobile/scripts/gen-vehicles.mjs

Run it from the repo root. Each is one of the vehicles in `scripts/car-models/drawn`,
built afresh and rendered in headless Chrome by the app's own renderer.
"""

import base64
import csv
import json
import os
import struct
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from io import BytesIO
from pathlib import Path

sys.dont_write_bytecode = True
MODELS = Path(__file__).parent.parent / 'car-models'
sys.path.insert(0, str(MODELS))

import batch
import numpy as np
from kit import crisp, plan_of
from PIL import Image, ImageColor
from playwright.sync_api import sync_playwright
from review import run, script
from scipy import ndimage

OUT = Path('apps/mobile/assets/vehicles')
WORK = Path('.car-models/shapes')
LOOKS = {
    'hatch': 'perodua-myvi-3f',
    'sedan': 'honda-city-8',
    'suv': 'proton-x70-4',
    'mpv': 'perodua-alza-2',
    'pickup': 'toyota-hilux-7',
    'crossover': 'proton-e-mas-5-1',
    'kapcai': 'yamaha-y15zr-1',
    'sport': 'yamaha-yzf-r25-1',
    'scooter': 'yamaha-nmax-1',
}
# The size of each picture. Screens are laid out around these, so a vehicle of another
# shape stands on the bottom edge of the same frame.
FRAMES = {
    'hatch': (980, 406),
    'sedan': (980, 359),
    'suv': (980, 396),
    'mpv': (980, 392),
    'pickup': (980, 371),
    'crossover': (980, 430),
    'kapcai': (760, 463),
    'sport': (760, 447),
    'scooter': (760, 459),
    'top': (980, 1913),
    'hatch-foam': (980, 451),
}
BIKES = {'kapcai', 'scooter', 'sport'}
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
LANCZOS = Image.Resampling.LANCZOS
# Rendered this much larger, then reduced, so that edges are clean.
OVER = 3
LARGEST = 34000

JS = """
async ([mesh,tex,paints,wide,above])=>{
const image=new Image()
image.src='data:image/webp;base64,'+tex
await image.decode()
const model=load(Uint8Array.from(atob(mesh),s=>s.charCodeAt(0)).buffer)
const canvas=document.createElement('canvas')
canvas.width=wide
canvas.height=above?wide:Math.ceil(wide*model.height/model.length)
const gl=canvas.getContext('webgl',{antialias:true,preserveDrawingBuffer:true})
if(!gl)throw Error('No WebGL context')
const car=create(gl,{...model,texture:image})
const turn=above?-Math.PI/2:0
try{
 return paints.map(paint=>{
  car.draw({yaw:turn,pitch:-turn,paint,width:canvas.width,height:canvas.height,shadow:false,baseline:canvas.height})
  if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL draw failed')
  return canvas.toDataURL().split(',')[1]
 })
}finally{car.dispose();gl.getExtension('WEBGL_lose_context')?.loseContext()}
}
"""


def make_models():
    for name in ('sheets', 'out'):
        (WORK / name).mkdir(parents=True, exist_ok=True)
    with open('packages/data/research/catalogue/looks.csv') as f:
        rows = {row['look']: row for row in csv.DictReader(f)}
    code = [MODELS / 'build.py', batch.drawn / 'kit.py', batch.drawn / 'bike.py', MODELS / 'motorcycle.py']

    def stale(look):
        made = WORK / 'out' / f'{look}.webp'
        described = batch.drawn / f'{look}.json'
        return not made.exists() or made.stat().st_mtime < max(
            path.stat().st_mtime for path in (described, *code)
        )

    looks = [look for look in LOOKS.values() if '--all' in sys.argv or stale(look)]
    if not looks:
        return
    for look in looks:
        path = batch.drawn / f'{look}.json'
        kit = 'bike.py' if batch.read(look).get('bike') else 'kit.py'
        subprocess.run(
            [sys.executable, str(batch.drawn / kit), str(WORK / 'sheets'), str(path)],
            check=True,
            stdout=subprocess.DEVNULL,
        )
    _, failures = run([rows[look] for look in looks], WORK)
    if failures:
        raise SystemExit(f'Not drawn: {failures}')


def render(page, name, wide, above=False):
    mesh = WORK / 'out' / f'{LOOKS[name]}.kcar'
    files = [base64.b64encode(f.read_bytes()).decode() for f in (mesh, mesh.with_suffix('.webp'))]
    paints = [f'#{paint}' for paint in PAINTS.values()]
    shots = page.evaluate(JS, [*files, paints, wide, above])
    images = [Image.open(BytesIO(base64.b64decode(shot))).convert('RGBA') for shot in shots]
    # The paints share an outline, so they share a crop.
    box = images[0].getchannel('A').point(lambda v: 255 if v > 65 else 0).getbbox()
    return dict(zip(PAINTS, (image.crop(box) for image in images))), box


def fit(image, width):
    return image.resize((width, round(width * image.height / image.width)), LANCZOS)


def export(image, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    # Fewer steps of transparency take far less room, and nobody can see them.
    alpha = np.asarray(image.getchannel('A'), float) / 255
    image.putalpha(Image.fromarray((np.round(alpha * 31) / 31 * 255).astype('uint8')))
    low, high, best = 40, 90, None
    while low <= high:
        quality = (low + high) // 2
        buf = BytesIO()
        image.save(buf, 'WEBP', quality=quality, method=4)
        if buf.tell() <= LARGEST:
            best, low = buf, quality + 4
        else:
            high = quality - 4
    path.write_bytes((best or buf).getvalue())


def fitted(size, frame):
    """How wide a picture of this size is in the frame."""
    return round(min(frame[0], frame[1] * size[0] / size[1]))


def finish(image, name, path):
    frame = FRAMES[name]
    small = fit(image, fitted(image.size, frame))
    framed = Image.new('RGBA', frame)
    framed.paste(small, ((frame[0] - small.width) // 2, frame[1] - small.height))
    export(framed, path)


def finish_foam(image, wheels):
    foamed = foam(fit(image, FRAMES['hatch-foam'][0] * 2), wheels)
    finish(foamed, 'hatch-foam', OUT / 'hatch-foam.webp')


def hubs(name, wide, box):
    """Where the wheels are, as parts of the width of the finished picture."""
    look = LOOKS[name]
    if name in BIKES:
        bike = batch.read(look)
        wheels = [(bike[end]['at'][0] / 100, bike[end]['r'] / 100) for end in ('rear', 'front')]
    else:
        mesh = (WORK / 'out' / f'{look}.kcar').read_bytes()
        (length,) = struct.unpack_from('<H', mesh, 10)
        records = [struct.unpack_from('<4H', mesh, at) for at in (16, 24)]
        wheels = [(x / length, radius / length) for x, _, radius, _ in records]
    across = box[2] - box[0]
    (rear, a), (front, b) = wheels
    frame = FRAMES[name]
    share = fitted((across, box[3] - box[1]), frame) / frame[0]

    def place(x):
        return round((x * wide - box[0]) / across * share + (1 - share) / 2, 5)

    radius = round((a + b) / 2 * wide / across * share, 5)
    return dict(rearX=place(rear), frontX=place(front), radius=radius)


def glaze(page, images):
    """Draws the front and rear glass of the car from above. Seen from there, the renderer
    is fading from one view of the car to another just where the roof meets them."""
    car = batch.read(LOOKS['hatch'])
    plan = plan_of(car)
    size = images['white'].size
    long, half = size[1], size[1] * car['size'][1] / car['size'][0] / 2

    def place(points):
        return [[size[0] / 2 + y / 100 * half, long * (1 - x / 100), *c] for x, y, *c in points]

    paths, joins = '', []
    for key in ('screen', 'rearScreen'):
        points = plan[key]
        other = [[x, -y, *c] for x, y, *c in points[::-1] if y > 0.01]
        around = place([*points, *other])
        paths += f'<path d="{crisp(around, 28)}"/>'
        joins.append((around[0][1], max(x for x, *_ in place(points[1:3]))))
    page.set_viewport_size(dict(width=size[0], height=size[1]))
    page.set_content(
        '<style>body{margin:0}svg{display:block}</style>'
        f'<svg width="{size[0]}" height="{size[1]}"><linearGradient id="g">'
        '<stop stop-color="#23282c"/><stop offset=".5" stop-color="#343b44"/>'
        '<stop offset="1" stop-color="#23282c"/></linearGradient>'
        f'<g fill="url(#g)" stroke="#101113" stroke-width="14">{paths}</g></svg>'
    )
    glass = Image.open(BytesIO(page.screenshot(omit_background=True))).convert('RGBA')
    (front, reach), (back, _) = joins
    middle, reach = size[0] // 2, round(reach - size[0] / 2)
    out = {}
    for paint, image in images.items():
        image = image.copy()
        # Clean roof, carried up to each window from where the fading ends.
        for start, end in ((front, front + long * 0.078), (back, back - long * 0.016)):
            row = image.crop((middle - reach, round(end), middle + reach, round(end) + 1))
            low, high = sorted((round(start), round(end)))
            image.paste(row.resize((2 * reach, high - low)), (middle - reach, low))
        image.alpha_composite(glass)
        out[paint] = image
    return out


def mirrors(page, images):
    """Door mirrors for the car from above. The renderer's are made to be seen from the side."""
    wide, long = images['white'].size
    unit = wide / 980
    shape = (
        'M132 604C108 588 60 582 26 594C6 601 0 616 3 634C5 645 12 650 24 649'
        'C62 646 96 652 118 664C126 668 134 662 134 652Z'
    )
    page.set_viewport_size(dict(width=wide, height=long))
    page.set_content(
        '<style>body{margin:0}svg{display:block}</style>'
        f'<svg width="{wide}" height="{long}" viewBox="0 0 {wide / unit} {long / unit}">'
        '<linearGradient id="g" x2="0" y2="1"><stop stop-color="#fff"/>'
        '<stop offset=".6" stop-color="#eceef0"/><stop offset="1" stop-color="#a5abb1"/>'
        '</linearGradient><g id="m"><path d="M112 612L142 606L142 668L112 660Z" fill="#16181a"/>'
        '<path d="M14 640C54 640 96 646 122 660L118 672C92 660 54 655 20 656Z" fill="#16181a"/>'
        f'<path d="{shape}" fill="url(#g)" stroke="#8b9095" stroke-width="2"/></g>'
        '<use href="#m" transform="translate(980 0) scale(-1 1)"/></svg>'
    )
    drawn = Image.open(BytesIO(page.screenshot(omit_background=True))).convert('RGBA')
    ink = np.asarray(drawn, float)
    # The edge of the body, clear of the mirrors.
    row = np.asarray(images['white'])[round(540 * unit), :, 3]
    edge = int(np.argmax(row > 128))
    top, end, inner = round(556 * unit), round(700 * unit), round(112 * unit)
    out = {}
    for paint, image in images.items():
        pixels = np.asarray(image).copy()
        for flip in (1, -1):
            side = pixels[:, ::flip]
            side[top:end, :edge] = 0
            side[top:end, edge:inner] = side[top - 1, edge:inner]
        colour = pixels[round(300 * unit), wide // 2, :3] / 255
        painted = ink.copy()
        painted[..., :3] *= np.where(ink[..., :3] > 60, colour, 1)
        cap = Image.fromarray(painted.round().astype('uint8'), 'RGBA')
        out[paint] = Image.fromarray(pixels, 'RGBA')
        out[paint].alpha_composite(cap)
    return out


def smooth(x, low, high):
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def foam(car, wheels):
    """Snow foam over a car: a pile of round lumps, lit from above, that runs down it."""
    rng = np.random.default_rng(7)
    lift = 44
    wide, tall = car.width, car.height + lift
    canvas = Image.new('RGBA', (wide, tall))
    canvas.paste(car, (0, lift))
    solid = np.asarray(canvas.getchannel('A')) > 127
    glass = solid & (np.asarray(canvas.convert('L')) < 95)
    glass[int(tall * 0.5) :] = False
    top = np.where(solid.any(0), solid.argmax(0), tall)
    unit = wide / 980
    height = np.zeros((tall, wide), np.float32)

    def lump(x, y, r, tallness=1.0, stretch=1.0):
        x0, x1 = max(0, int(x - r)), min(wide, int(x + r) + 2)
        y0, y1 = max(0, int(y - r * stretch)), min(tall, int(y + r * stretch) + 2)
        if x0 >= x1 or y0 >= y1:
            return
        yy, xx = np.mgrid[y0:y1, x0:x1]
        d = ((xx - x) / r) ** 2 + ((yy - y) / (r * stretch)) ** 2
        ball = np.sqrt(np.clip(1 - d, 0, 1)) * r * tallness
        part = height[y0:y1, x0:x1]
        np.maximum(part, ball, out=part)

    def edge(x):
        """How far down the thick foam comes, in parts of the height."""
        t = x / wide
        return 0.40 + 0.035 * np.sin(t * 19) + 0.03 * np.sin(t * 41 + 1) + 0.07 * smooth(t, 0.6, 0.95)

    def drip(x, y, length, r):
        for s in np.linspace(0, 1, max(2, int(length / (r * 0.18)))):
            # Thin in the middle, with a heavy drop at the end.
            lump(x, y + s * length, r * (1 - 0.42 * np.sin(np.pi * min(1, s * 1.05))), 0.8)
        lump(x, y + length, r * 1.12, 1, 1.25)

    # Over the windows it has slid off in patches.
    patches = ndimage.gaussian_filter(rng.standard_normal(glass.shape), (26 * unit, 17 * unit))
    patches /= patches.std()
    for _ in range(3000):
        x = rng.uniform(0, wide - 1)
        start, end = top[int(x)], edge(x) * tall
        if start >= tall * 0.8:
            continue
        end = max(end, start + 20 * unit)
        y = rng.uniform(start + 4 * unit, end)
        if y > start + 34 * unit and glass[int(y), int(x)]:
            if patches[int(y), int(x)] > 0.45:
                lump(x, y, rng.uniform(4, 11) * unit)
        else:
            lump(x, y, rng.uniform(8, 17) * unit)
    for x in np.arange(0.2, 0.72, 0.047):
        x = (x + rng.uniform(-0.014, 0.014)) * wide
        drip(x, top[int(x)] + 30 * unit, rng.uniform(16, 62) * unit, rng.uniform(5, 9) * unit)
    for x in np.arange(0.035, 0.98, 0.036):
        x = (x + rng.uniform(-0.011, 0.011)) * wide
        y = max(edge(x) * tall, top[int(x)] + 14 * unit)
        drip(x, y, rng.choice([18, 34, 56, 92], p=[0.3, 0.32, 0.24, 0.14]) * unit, rng.uniform(7, 12) * unit)
    # Over the top half of each tyre, and running down it.
    r = wheels['radius'] * wide
    for hub in (wheels['rearX'] * wide, wheels['frontX'] * wide):
        for _ in range(230):
            a = rng.uniform(np.pi * 1.0, np.pi * 2.0)
            away = rng.uniform(0.66, 1.1) * r
            lump(hub + np.cos(a) * away, tall - r + np.sin(a) * away, rng.uniform(5, 11) * unit)
        for x in (-0.86, -0.5, -0.12, 0.3, 0.68):
            y = tall - r - np.sqrt(1 - x * x) * r * 0.62
            drip(hub + x * r, y, rng.uniform(16, 50) * unit, rng.uniform(6, 9) * unit)
    # Flecks on the doors.
    for _ in range(170):
        x, y = rng.uniform(0.03, 0.97) * wide, rng.uniform(0.42, 0.84) * tall
        if solid[int(y), int(x)]:
            lump(x, y, rng.uniform(1.4, 4.6) * unit, 0.9)

    # What shows of the windows between the runs.
    cover = smooth(height, 0.4 * unit, 3.2 * unit)
    soft = ndimage.gaussian_filter(height, 2.1 * unit) + 0.55 * ndimage.gaussian_filter(
        height, 8 * unit
    )
    grain = ndimage.gaussian_filter(rng.standard_normal(height.shape), 1.5 * unit)
    dy, dx = np.gradient(soft + grain * 1.1 * unit)
    n = np.stack([-dx, -dy, np.full_like(dx, 1.15)])
    n /= np.linalg.norm(n, axis=0)
    light = np.clip(n[0] * 0.22 + n[1] * -0.62 + n[2] * 0.75, 0, 1)
    # Hollows between lumps, and the underside of the whole blanket, are darker.
    hollow = np.clip((ndimage.gaussian_filter(height, 9 * unit) - height) / (12 * unit), 0, 1)
    tone = np.clip(0.2 + 0.95 * light - 0.3 * hollow, 0, 1)[..., None]
    shade, bright = (np.array(ImageColor.getrgb(c), float) for c in ('#A9B8D2', '#FFFFFF'))
    white = shade + (bright - shade) * smooth(tone, 0.1, 0.95)

    under = np.asarray(canvas, float)
    cast = ndimage.gaussian_filter(np.roll(cover, int(5 * unit), 0), 5 * unit)[..., None]
    rgb = under[..., :3] * (1 - 0.34 * cast)
    mix = cover[..., None]
    alpha = under[..., 3:] / 255
    full = mix + alpha * (1 - mix)
    colour = (white * mix + rgb * alpha * (1 - mix)) / np.maximum(full, 1e-4)
    result = np.concatenate([colour, full * 255], 2)
    return Image.fromarray(np.clip(result, 0, 255).round().astype('uint8'), 'RGBA')


def main():
    make_models()
    sizes = {}
    chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    with ProcessPoolExecutor(4) as pool, sync_playwright() as p:
        jobs = []
        browser = p.chromium.launch(
            executable_path=os.getenv('CHROME_BIN') or (chrome if Path(chrome).exists() else None),
            args=['--enable-unsafe-swiftshader'],
        )
        page = browser.new_page()
        page.add_script_tag(content=script())
        for name in [*LOOKS, 'top']:
            above = name == 'top'
            width, height = FRAMES[name]
            wide = 4000 if above else width * OVER
            images, box = render(page, 'hatch' if above else name, wide, above)
            if above:
                images = mirrors(browser.new_page(), glaze(browser.new_page(), images))
            for paint, image in images.items():
                jobs.append(pool.submit(finish, image, name, OUT / name / f'{paint}.webp'))
            sizes[name] = dict(width=width, height=height)
            if not above:
                sizes[name] |= hubs(name, wide, box)
            if name == 'hatch':
                jobs.append(pool.submit(finish_foam, images['silver'], sizes[name]))
        browser.close()
        for job in jobs:
            job.result()
    width, height = FRAMES['hatch-foam']
    wheels = {key: sizes['hatch'][key] for key in ('rearX', 'frontX', 'radius')}
    sizes['hatch-foam'] = dict(width=width, height=height, **wheels)
    (OUT / 'sizes.json').write_text(json.dumps(sizes, indent=2) + '\n')


if __name__ == '__main__':
    main()
