"""Load the shipped mesh and shaders in headless Chrome, then compare to source."""

import base64
import hashlib
import io
import os
import struct
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
sys.path.insert(0, str(Path(__file__).parent / "drawn"))
import motorcycle
from build import Mesh, build
from kit import read
from PIL import Image
from playwright.sync_api import Error as PlaywrightError
from playwright.sync_api import sync_playwright
from scipy import ndimage as nd

JS = """
async ([mesh,tex])=>{
const image=new Image()
image.src='data:image/webp;base64,'+tex
await image.decode()
const model=load(Uint8Array.from(atob(mesh),s=>s.charCodeAt(0)).buffer)
const canvas=document.createElement('canvas')
canvas.width=880
canvas.height=Math.ceil(880*Math.max(.50,model.height/model.length+.07))
const gl=canvas.getContext('webgl',{antialias:true,preserveDrawingBuffer:true})
if(!gl)throw Error('No WebGL context')
let car=create(gl,{...model,texture:image})
// A crack is a hole in the body. Daylight between a mirror and its door is not one,
// so the outlines that are checked for holes are drawn without the mirrors.
const kinds=new DataView(model.vertices.buffer,model.vertices.byteOffset)
const body=[]
for(let i=0;i<model.indices.length;i+=3)if(kinds.getUint8(model.indices[i]*16+9)!==4)body.push(...model.indices.slice(i,i+3))
try {
 const angles=[0,.85,-.85,Math.PI/2,-Math.PI/2]
 if (model.kind==='solid') for(let i=1;i<16;i++) if(i!==4&&i!==12)angles.push(i*Math.PI/8)
 const shot=(yaw,i)=>{
   car.draw({yaw,pitch:i===1||i===2?.105:0,paint:['#a1a9b0','#cb152d','#f5f5f4','#e5e5e5','#e5e5e5'][i]??'#a1a9b0',width:canvas.width,height:canvas.height,shadow:false})
   if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL draw failed')
   return canvas.toDataURL().split(',')[1]
 }
 const whole=angles.slice(0,5).map(shot)
 car.dispose()
 car=create(gl,{...model,indices:new Uint16Array(body),texture:image})
 return [whole,angles.map(shot)]
}finally{car.dispose();gl.getExtension('WEBGL_lose_context')?.loseContext()}
}
"""


def script():
    return subprocess.check_output(
        [
            "node",
            "--input-type=module",
            "-e",
            """
import fs from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
for (const name of ['format','letters.generated','plate','renderer'])console.log(stripTypeScriptTypes(fs.readFileSync('apps/mobile/src/ui/car/'+name+'.ts','utf8')).replaceAll('export ','').replace(/^import .*$/gm,''))
""",
        ],
        text=True,
    )


def crop(mask):
    y, x = np.where(mask)
    if not len(x):
        raise ValueError("empty render")
    return mask[y.min() : y.max() + 1, x.min() : x.max() + 1]


def check_wheels(mesh, side):
    count, _, length = struct.unpack_from("<3H", mesh, 6)
    data = np.frombuffer(mesh, dtype=np.uint8, count=count * 16, offset=32).reshape(
        -1, 16
    )
    xyz = data[data[:, 9] == 1, :6].copy().view("<i2") / 10
    for i in range(2):
        x, y, r, _ = struct.unpack_from("<4H", mesh, 16 + 8 * i)
        x -= length / 2
        for sign in [-1, 1]:
            pts = xyz[(xyz[:, 0] * x > 0) & (xyz[:, 2] * sign > 0)]
            radius = np.hypot(pts[:, 0] - x, pts[:, 1] - y)
            if (
                abs(pts[:, 1].min()) > 0.15
                or y != r
                or abs(np.ptp(pts[:, 0]) - 2 * r) > 1.2
                or abs(np.ptp(pts[:, 1]) - 2 * r) > 1.2
                or max(radius) > r + 1.6
            ):
                raise ValueError("wheel geometry")
            if np.count_nonzero(abs(radius - r) < 1.6) < 32:
                raise ValueError("wheel not round")
        start = int((x / length + 0.5) * side.shape[1])
        if not side[-3:, start - 12 : start + 12].any():
            raise ValueError("wheel contact missing")


def check_open(side, opened, L, H):
    """The outline an open car is held to has no cabin, so its seats and the top of its
    windscreen are looked for by themselves."""
    h, w = side.shape
    if h / w * L / H < 0.93:
        raise ValueError("windscreen frame missing")
    x = opened["seat"][0] / 100 - 0.2 * (0.82 - 0.36) * H / L
    row = h - int(0.82 * H / L * w)
    if side[row, int((x - 0.01) * w) : int((x + 0.01) * w)].mean() < 0.8:
        raise ValueError("seats missing")


def validate(mesh, webp, views, bodies, mask, cycle, opened=None):
    if len(mesh) + len(webp) >= (300000 if cycle else 260000):
        raise ValueError("too large a file")
    side = crop(np.asarray(views[0])[:, :, 3] > 127)
    source = (
        cv2.resize(
            crop(mask).astype("float32"),
            side.shape[::-1],
            interpolation=cv2.INTER_AREA,
        )
        > 0.5
    )
    iou = np.sum(side & source) / np.sum(side | source)
    holes = []
    # Adjacent silhouettes (mirror and A-pillar) leave diagonal exterior
    # pixels. Flood from all eight neighbours, preserving enclosed holes.
    for view in bodies:
        silhouette = np.asarray(view)[:, :, 3] > 127
        gaps = nd.binary_fill_holes(silhouette, structure=np.ones((3, 3))) & ~silhouette
        # Where the sill meets the floor a hairline can show, a pixel or two deep and
        # hidden by the shade there. Anything deeper, or a longer seam, is a hole.
        deep = int(nd.binary_opening(gaps, structure=np.ones((3, 3))).sum())
        thin = int(gaps.sum()) - deep
        holes.append(deep + (thin if thin > 30 else 0))
    # A motorcycle is full of daylight.
    if not cycle and max(holes) > 0:
        raise ValueError(f"holes {holes}")
    if iou < 0.936:
        raise ValueError(f"side overlap {iou:.4f}")
    if not cycle:
        check_wheels(mesh, side)
    if opened:
        length, height = struct.unpack_from("<2H", mesh, 10)
        check_open(side, opened, length, height)
    return round(float(iou), 4)


def run(rows, root):
    """Builds each sheet, renders it as the app does and checks it. What passed, and why
    the rest did not."""
    made, failures = {}, {}
    with sync_playwright() as p:
        default = Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
        executable = os.getenv("CHROME_BIN") or (
            str(default) if default.exists() else None
        )
        browser = p.chromium.launch(
            executable_path=executable, args=["--enable-unsafe-swiftshader"]
        )
        page, easel = browser.new_page(), browser.new_page()
        page.add_script_tag(content=script())
        for row in rows:
            name = row["look"]
            path = root / "out" / name
            try:
                sheet = root / "sheets" / f"{name}.png"
                spec = read(Path(__file__).parent / "drawn" / f"{name}.json")
                cycle = bool(spec.get("bike"))
                if cycle:
                    mask = motorcycle.make(spec, easel, row, sheet, path, Mesh())
                else:
                    mask = build(row, sheet, path)
                mesh, webp = [
                    path.with_suffix(ext).read_bytes() for ext in (".kcar", ".webp")
                ]
                views, bodies = [
                    [
                        Image.open(io.BytesIO(base64.b64decode(data))).convert("RGBA")
                        for data in shots
                    ]
                    for shots in page.evaluate(
                        JS, [base64.b64encode(b).decode() for b in [mesh, webp]]
                    )
                ]
                validate(mesh, webp, views, bodies, mask, cycle, spec.get("open"))
                made[name] = {
                    "look": name,
                    "version": hashlib.sha256(mesh + webp).hexdigest(),
                    "bytes": len(mesh) + len(webp),
                }
            except (
                ValueError,
                IndexError,
                struct.error,
                cv2.error,
                PlaywrightError,
                OSError,
                ArithmeticError,
            ) as e:
                failures[name] = str(e) or repr(e)
                for ext in (".kcar", ".webp"):
                    path.with_suffix(ext).unlink(missing_ok=True)
        browser.close()
    return made, failures
