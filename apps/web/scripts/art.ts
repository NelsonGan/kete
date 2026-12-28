// Draws the pictures in public/: the vehicles side on, and the link previews. Only
// needed after a change to one of them.
//
//   pnpm --filter @kete/web art [folder of app screenshots]
//
// Needs Google Chrome, and the 3D drawings in `.car-models/code/out` (see scripts/car-models).
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { drawnLook, PAINTS } from '@kete/shared'
import { build } from 'esbuild'
import sharp from 'sharp'
import { copies } from '../src/copy/index.ts'
import { BORROWED, ROOM } from '../src/model.ts'
import { dial, logo } from '../src/page/parts.ts'
import { themeCss } from '../src/page/theme.ts'
import { rides } from '../src/rides.ts'
import { LANGUAGES, NAMES } from '../src/site.ts'

const root = join(import.meta.dirname, '..')
const models = process.env.CAR_MODELS ?? join(root, '../../.car-models/code/out')
const browser = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find((path) => path && existsSync(path))
if (!browser) throw new Error('Set CHROME to the browser')
const work = mkdtempSync(join(tmpdir(), 'kete-art-'))
const pub = (path: string) => join(root, 'public', path)
for (const dir of ['cars', 'og', 'shots']) mkdirSync(pub(dir), { recursive: true })

// Driven over its own debugging socket, which saves a dependency.
const chrome = spawn(
  browser,
  [
    '--headless=new',
    '--no-first-run',
    `--user-data-dir=${join(work, 'profile')}`,
    '--allow-file-access-from-files',
    '--hide-scrollbars',
    '--remote-debugging-port=0',
    'about:blank',
  ],
  { stdio: 'ignore' },
)
process.on('exit', () => chrome.kill())
const portFile = join(work, 'profile/DevToolsActivePort')
for (let i = 0; i < 100 && !existsSync(portFile); i += 1) await setTimeout(100)
const port = readFileSync(portFile, 'utf8').split('\n')[0]
const targets = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as {
  type: string
  webSocketDebuggerUrl: string
}[]
const socket = new WebSocket(targets.find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? '')
await once(socket, 'open')
let calls = 0
function send<T>(method: string, params: object = {}): Promise<T> {
  calls += 1
  const id = calls
  return new Promise((resolve, reject) => {
    const hear = (event: MessageEvent) => {
      const reply = JSON.parse(String(event.data))
      if (reply.id !== id) return
      socket.removeEventListener('message', hear)
      const failed = reply.error ?? reply.result.exceptionDetails
      if (failed) reject(new Error(JSON.stringify(failed)))
      else resolve(reply.result)
    }
    socket.addEventListener('message', hear)
    socket.send(JSON.stringify({ id, method, params }))
  })
}
const evaluate = async (expression: string): Promise<unknown> =>
  (
    await send<{ result: { value: unknown } }>('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
  ).result.value
async function open(html: string) {
  const file = join(work, 'page.html')
  writeFileSync(file, `<!doctype html>${html}`)
  await send('Page.enable')
  const loaded = new Promise<void>((resolve) => {
    const hear = (event: MessageEvent) => {
      if (JSON.parse(String(event.data)).method !== 'Page.loadEventFired') return
      socket.removeEventListener('message', hear)
      resolve()
    }
    socket.addEventListener('message', hear)
  })
  await send('Page.navigate', { url: pathToFileURL(file).href })
  await loaded
}

// Every vehicle through the app's own renderer, in the paint most of them wear.
const base64 = (look: string, ext: string) =>
  readFileSync(join(models, `${look}.${ext}`)).toString('base64')
const { outputFiles } = await build({
  stdin: {
    resolveDir: root,
    loader: 'ts',
    contents: `
import { create } from '../mobile/src/ui/car/renderer.ts'
import { load } from '../mobile/src/ui/car/format.ts'
const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
const canvas = document.createElement('canvas')
canvas.width = 1000
const gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: true })
window.draw = async ({ paint, mesh, picture, alone }) => {
  const texture = await createImageBitmap(new Blob([bytes(picture)], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  const geometry = load(bytes(mesh).buffer)
  // Alone, it fills the picture from edge to edge, as the app's plain drawings do.
  canvas.height = Math.round(((alone ? 1000 : ${1000 / ROOM}) * geometry.height) / geometry.length / (alone ? 1 : 0.94))
  const car = create(gl, { ...geometry, texture })
  car.draw({ yaw: 0, pitch: 0, paint, width: canvas.width, height: canvas.height, shadow: !alone, baseline: canvas.height * (alone ? 1 : 0.94) })
  car.dispose()
  return canvas.toDataURL().split(',')[1]
}`,
  },
  bundle: true,
  write: false,
  format: 'esm',
})
await open(`<body><script type="module">${outputFiles[0]?.text}</script>`)
const drawn: [look: string, data: string][] = []
for (const { look, paint } of rides) {
  const input = { paint, mesh: base64(look, 'kcar'), picture: base64(look, 'webp') }
  drawn.push([look, String(await evaluate(`draw(${JSON.stringify(input)})`))])
}
const aspects: Record<string, number> = {}
await Promise.all(
  drawn.map(async ([look, data]) => {
    const image = sharp(Buffer.from(data, 'base64'))
    const { height = 0 } = await image.metadata()
    aspects[look] = Number((1000 / ROOM / height / 0.94).toFixed(3))
    const webp = (width: number, quality: number, name: string) =>
      image.clone().resize({ width }).webp({ quality, alphaQuality: 80 }).toFile(pub(name))
    await webp(1000, 80, `cars/${look}-1000.webp`)
    await webp(640, 78, `cars/${look}-640.webp`)
    await image
      .clone()
      .extract({ left: 84, top: 0, width: 832, height })
      .resize({ width: 176, height: 96, fit: 'contain', position: 'bottom', background: '#0000' })
      .webp({ quality: 74, alphaQuality: 70 })
      .toFile(pub(`cars/${look}-thumb.webp`))
  }),
)

// Bodies with no plain drawing in the app, from the car that stands in for each, in every
// paint: a coupe shown as a sedan is wrong at a glance.
const made = Object.fromEntries(
  readdirSync(models)
    .filter((file) => file.endsWith('.kcar'))
    .map((file) => [file.replace('.kcar', ''), true]),
)
for (const body of BORROWED) {
  const look = drawnLook('', made, body)
  if (!look) throw new Error(`Nothing stands in for a ${body}`)
  mkdirSync(pub(`shapes/${body}`), { recursive: true })
  const files = { mesh: base64(look, 'kcar'), picture: base64(look, 'webp') }
  for (const [name, paint] of Object.entries(PAINTS)) {
    const input = JSON.stringify({ ...files, paint, alone: true })
    const image = sharp(Buffer.from(String(await evaluate(`draw(${input})`)), 'base64'))
    const { height = 0 } = await image.metadata()
    aspects[body] = Number((1000 / height).toFixed(3))
    await image
      .resize({ width: 800 })
      .webp({ quality: 78, alphaQuality: 80 })
      .toFile(pub(`shapes/${body}/${name}.webp`))
  }
}

writeFileSync(
  join(root, 'src/aspects.json'),
  `${JSON.stringify(aspects, Object.keys(aspects).sort(), 2)}\n`,
)

const icon = pathToFileURL(join(root, '../mobile/assets/icons/icon.png')).href
// What a shared link shows.
const font = (name: string) => pathToFileURL(pub(`fonts/${name}.woff2`)).href
for (const language of LANGUAGES) {
  const copy = copies[language]
  const car = rides[0]
  if (!car) break
  await open(
    `<body data-face="kuning" lang="${NAMES[language].tag}"><style>
@font-face{font-family:Wide;src:url(${font('KeteWide-SemiBold')})}@font-face{font-family:Text;src:url(${font('KeteText-SemiBold')})}
${themeCss()}*{box-sizing:border-box}body{margin:0;width:1200px;height:630px;overflow:hidden;background:var(--panel);color:var(--p-ink);position:relative}
h1{position:absolute;left:64px;top:176px;width:560px;margin:0;font:400 70px/1.03 Wide;letter-spacing:-.045em;text-wrap:balance}
p{position:absolute;left:64px;bottom:58px;margin:0;font:27px/1.3 Text;color:var(--p-ink2)}
.app{position:absolute;left:64px;top:46px;width:92px;height:92px;border-radius:22px;box-shadow:0 8px 22px rgb(21 24 29/.2)}.logo{position:absolute;left:176px;top:62px;font:57px/62.5px Wide;letter-spacing:-3.1px}.logo svg{position:absolute;left:3px;top:0;width:142px;height:62.5px;stroke:currentColor;stroke-width:3.4;stroke-linecap:round}
.face{position:absolute;right:-30px;bottom:62px;width:640px}.dial{display:block;width:100%;overflow:visible}.dial path{stroke-width:3;stroke-linecap:round}.on{stroke:var(--p-on)}.off{stroke:var(--p-off)}.needle{transform-origin:180px 200px}.needle path{fill:var(--p-needle)}
.face img{position:absolute;left:7%;bottom:0;width:86%}h1:lang(ms){font-size:58px}h1:lang(zh){font:700 62px/1.25 Wide,"PingFang SC",sans-serif;letter-spacing:0}</style>
<img class="app" src="${icon}">${logo()}<h1>${copy.heading}</h1><p>${copy.soon}</p>
<div class="face">${dial(0.7, [])}<img src="${pathToFileURL(pub(`cars/${car.look}-1000.webp`)).href}"></div>`,
  )
  await evaluate('document.fonts.ready.then(() => true)')
  const { data } = await send<{ data: string }>('Page.captureScreenshot', {
    clip: { x: 0, y: 0, width: 1200, height: 630, scale: 1 },
    captureBeyondViewport: true,
  })
  await sharp(Buffer.from(data, 'base64'))
    .png({ palette: true, quality: 90 })
    .toFile(pub(`og/${language}.png`))
}

// Screens of the app, taken on a device: <language>-<name>.png, as `shots` in the copy.
const screens = process.argv[2]
if (screens)
  await Promise.all(
    LANGUAGES.flatMap((language) =>
      copies[language].shots.list.map(([id]) =>
        sharp(join(screens, `${language}-${id}.png`))
          .resize({ width: 603 })
          .webp({ quality: 80 })
          .toFile(pub(`shots/${language}-${id}.webp`)),
      ),
    ),
  )
socket.close()
process.exit()
