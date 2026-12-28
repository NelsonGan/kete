// Puts the car (car.webp) on every icon and splash the app and the web pages need.
//   node scripts/app-icons/build.mjs
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const OUT = new URL('../../apps/mobile/assets/icons/', import.meta.url)
const BRAND = new URL('../../apps/cloudflare/workers/api/src/icon.generated.ts', import.meta.url)
const CAR = fileURLToPath(new URL('car.webp', import.meta.url))
const YELLOW = '#FFCB05'
const { width: W, height: H } = await sharp(CAR).metadata()

/** The car in the middle of a square, `share` of it wide, with its shadow if asked. */
async function square(size, share, { background, shadow, car = CAR } = {}) {
  const width = Math.round(size * share)
  const height = Math.round((width * H) / W)
  const left = Math.round((size - width) / 2)
  const top = Math.round((size - height) / 2)
  const ground = top + height * 0.9
  const base = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${
      background ? `<rect width="100%" height="100%" fill="${background}"/>` : ''
    }${
      shadow
        ? `<ellipse cx="${size / 2}" cy="${ground}" rx="${width * 0.5}" ry="${height * 0.12}" fill="${shadow}"/>`
        : ''
    }</svg>`,
  )
  const image = sharp(base).composite([
    { input: await sharp(car).resize(width, height, { fit: 'fill' }).png().toBuffer(), left, top },
  ])
  return background ? sharp(await image.png().toBuffer()).removeAlpha() : image
}
/** One colour: what is light on the car stays, and what is dark is cut out of it. */
async function stencil() {
  const { data } = await sharp(CAR).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  for (let i = 0; i < data.length; i += 4) {
    const light = (0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2]) / 255
    data[i + 3] = Math.round(data[i + 3] * Math.min(1, light * 1.1))
    data[i] = data[i + 1] = data[i + 2] = 255
  }
  return sharp(data, { raw: { width: W, height: H, channels: 4 } })
    .png()
    .toBuffer()
}
const write = async (name, image) =>
  (await image).png({ compressionLevel: 9 }).toFile(fileURLToPath(new URL(name, OUT)))

const gray = await sharp(CAR).grayscale().png().toBuffer()
const plain = await stencil()
const day = { shadow: '#DDAB00' }
await Promise.all([
  write('icon.png', square(1024, 0.84, { ...day, background: YELLOW })),
  write('icon-dark.png', square(1024, 0.84)),
  write('icon-tinted.png', square(1024, 0.84, { car: gray })),
  // Android crops an adaptive icon to its middle two thirds.
  write('android-foreground.png', square(1024, 0.57, day)),
  write('android-monochrome.png', square(1024, 0.57, { car: plain })),
  write('splash.png', square(1024, 0.8, day)),
  write('splash-dark.png', square(1024, 0.8)),
  write('notification.png', square(96, 0.98, { car: plain })),
])
const small = await (await square(256, 0.84, { ...day, background: YELLOW }))
  .webp({ quality: 88 })
  .toBuffer()
writeFileSync(
  BRAND,
  `// Written by scripts/app-icons/build.mjs. The app icon, 256 px square, as WebP.\nexport const ICON =\n  '${small.toString('base64')}'\n`,
)
console.log(`icons written, ${small.length} bytes for the web pages`)
