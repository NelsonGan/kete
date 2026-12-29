# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "pillow", "scipy", "opencv-python-headless","playwright"]
# ///
"""The small side-on picture of each drawing, in its model's commonest colour, for lists."""

import base64
import io
import json
import os
import subprocess
import sys
from pathlib import Path

sys.dont_write_bytecode = True
from PIL import Image
from playwright.sync_api import sync_playwright
from review import script

# The same view, room and shadow as the phone's own snapshot, at twice the size.
JS = """
async ([mesh,tex,paint,wide])=>{
const image=new Image()
image.src='data:image/webp;base64,'+tex
await image.decode()
const model=load(Uint8Array.from(atob(mesh),s=>s.charCodeAt(0)).buffer)
const canvas=document.createElement('canvas')
canvas.width=wide*2
canvas.height=Math.ceil(canvas.width*model.height/model.length/.94)
const gl=canvas.getContext('webgl',{antialias:true,preserveDrawingBuffer:true})
if(!gl)throw Error('No WebGL context')
const car=create(gl,{...model,texture:image})
try{
 car.draw({yaw:0,pitch:0,paint,width:canvas.width,height:canvas.height,shadow:true})
 return canvas.toDataURL().split(',')[1]
}finally{car.dispose();gl.getExtension('WEBGL_lose_context')?.loseContext()}
}
"""
PAINTS = """
import {readFileSync} from 'node:fs'
import {PAINTS} from './packages/shared/src/schema.ts'
const out={}
for(const m of JSON.parse(readFileSync('packages/data/src/catalogue.json','utf8')).models)
 for(const g of m.gens)for(const {look} of [g,...g.engines])if(look)out[look]??=PAINTS[m.paint]
console.log(JSON.stringify(out))
"""
WIDE = 288


def main():
    root = Path(".car-models/code")
    out = root / "out"
    paints = json.loads(
        subprocess.check_output(
            ["node", "--input-type=module", "-e", PAINTS], text=True
        )
    )
    todo = []
    for look in (x["look"] for x in json.loads((root / "index.json").read_text())):
        mesh, thumb = out / f"{look}.kcar", out / f"{look}-thumb.webp"
        if (
            not thumb.exists()
            or thumb.stat().st_mtime_ns < mesh.stat().st_mtime_ns
            or "--all" in sys.argv
        ):
            todo.append((look, mesh, thumb))
    if todo:
        with sync_playwright() as p:
            default = Path(
                "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
            )
            chrome = os.getenv("CHROME_BIN") or (
                str(default) if default.exists() else None
            )
            page = p.chromium.launch(
                executable_path=chrome, args=["--enable-unsafe-swiftshader"]
            ).new_page()
            page.add_script_tag(content=script())
            for look, mesh, thumb in todo:
                files = [mesh, mesh.with_suffix(".webp")]
                data = [base64.b64encode(f.read_bytes()).decode() for f in files]
                shot = page.evaluate(JS, [*data, paints.get(look, "#C9CED6"), WIDE])
                image = Image.open(io.BytesIO(base64.b64decode(shot))).convert("RGBA")
                size = (WIDE, round(WIDE * image.height / image.width))
                image.resize(size, Image.LANCZOS).save(thumb, quality=80, method=4)
    print(f"{len(todo)} thumbnails")


main()
