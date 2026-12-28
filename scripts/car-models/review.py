"""Load the shipped mesh and shaders in headless Chrome, then compare to source."""

import base64
import hashlib
import io
import os
import struct
import subprocess
from pathlib import Path

import cv2
import numpy as np
from build import BIKES, build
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


def check_wheels(mesh, side, card):
    if card:
        h, w = side.shape
        circles = []
        for half in [side[:, : w // 2], side[:, w // 2 :]]:
            bottom = np.where(half.any(0), h - 1 - half[::-1].argmax(0), -1)
            xs = np.where(bottom > h * 0.93)[0]
            if not len(xs) or bottom.max() < h - 5:
                raise ValueError("bike tyre above ground")
            # Fit the visible lower arc, since the fender hides the upper one.
            y = bottom[xs]
            x0, y0, c = np.linalg.lstsq(
                np.stack([2 * xs, 2 * y, np.ones_like(y)], 1), xs**2 + y**2, rcond=None
            )[0]
            r = np.sqrt(c + x0 * x0 + y0 * y0)
            residual = np.median(abs(np.hypot(xs - x0, y - y0) - r))
            if residual > 3 or not 0.09 < r / h < 0.42:
                raise ValueError(f"bike tyre arc {r / h:.3f}, error {residual:.1f}")
            circles.append(r)
        if max(circles) / min(circles) > 1.35:
            raise ValueError("bike tyre mismatch")
        return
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


def validate(mesh, webp, views, bodies, mask, card):
    if len(mesh) + len(webp) >= 260000:
        raise ValueError("over 260 KB")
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
        holes.append(int(gaps.sum()))
    if not card and max(holes) > 0:
        raise ValueError(f"holes {holes}")
    if iou < (0.97 if card else 0.936):
        raise ValueError(f"side overlap {iou:.4f}")
    check_wheels(mesh, side, card)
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
        page = browser.new_page()
        page.add_script_tag(content=script())
        for row in rows:
            name = row["look"]
            path = root / "out" / name
            try:
                mask = build(row, root / "sheets" / f"{name}.png", path)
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
                validate(mesh, webp, views, bodies, mask, row["body"] in BIKES)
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
