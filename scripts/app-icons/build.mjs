// Puts the car with the P sticker (car.mjs) on every icon, splash and title the app, the
// website and the API's web pages need.
//   node scripts/app-icons/build.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { iconSvg, stencilSvg, titleSvg } from './car.mjs'

const at = (path) => fileURLToPath(new URL(`../../${path}`, import.meta.url))
const ICONS = 'apps/mobile/assets/icons'
const TITLES = 'apps/mobile/assets/brand'
const WEB = 'apps/web/public'
const YELLOW = '#FFCB05'

const draw = (svg) => sharp(Buffer.from(svg))
const png = (path, image) => image.png({ compressionLevel: 9 }).toFile(at(path))

/** Cut off above the wheels, so the sticker and the plate are large enough to read. */
const CLOSE = { zoom: 1.25, ground: 1206, near: true }
/** Android crops an adaptive icon to its middle two thirds, often to a circle. */
const ADAPTIVE = { zoom: 0.79, ground: 884, near: true }
const WHOLE = { zoom: 1, ground: 930 }

/** At 16 px there is one pixel for each thing, so each is put down by hand. */
function dots() {
  const colours = { y: YELLOW, w: '#F7F8FA', g: '#1B2733', r: '#E5281E', k: '#0B0C0E' }
  const rows = [
    'yyyyyyyyyyyyyyyy',
    'yyyyyyyyyyyyyyyy',
    'yyywwwwwwwwwwyyy',
    'yywwwwwwwwwwwwyy',
    'yywrggggggggrwyy',
    'yywrgrrrggggrwyy',
    'yywrgrwrggggrwyy',
    'ywwrgrrrggggrwwy',
    'ywwrgrggggggrwwy',
    'ywwrwwwwwwwwrwwy',
    'wwwrwwwwwwwwrwww',
    'wwwwwwwwwwwwwwww',
    'wwwwkkkkkkkkwwww',
    'wwwwkkkkkkkkwwww',
    'wwwwwwwwwwwwwwww',
    'wwwwwwwwwwwwwwww',
  ]
  const cells = rows.flatMap((row, y) =>
    [...row].map((c, x) => `<path fill="${colours[c]}" d="M${x} ${y}h1v1h-1z"/>`),
  )
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" shape-rendering="crispEdges">${cells.join('')}</svg>`
}

/** Browser tabs and search results do not round an icon, so it comes with its corners cut. */
const cut = (size, svg) =>
  draw(svg).composite([
    {
      input: Buffer.from(
        `<svg viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" rx="${size * 0.2}"/></svg>`,
      ),
      blend: 'dest-in',
    },
  ])

/** The address has no background of its own, so there is one for day and one for night. */
const title = (name, ink) =>
  draw(titleSvg({ ...CLOSE, ink }))
    .webp({ quality: 90, alphaQuality: 100 })
    .toFile(at(`${TITLES}/${name}.webp`))

for (const folder of [ICONS, TITLES, WEB]) mkdirSync(at(folder), { recursive: true })
await Promise.all([
  png(`${ICONS}/icon.png`, draw(iconSvg({ ...CLOSE, paper: YELLOW })).removeAlpha()),
  // iOS puts its own dark background behind this one and the next.
  png(`${ICONS}/icon-dark.png`, draw(iconSvg(CLOSE))),
  // iOS wants this one with no colour of its own at all.
  png(`${ICONS}/icon-tinted.png`, draw(iconSvg(CLOSE)).grayscale().toColourspace('srgb')),
  png(`${ICONS}/android-foreground.png`, draw(iconSvg(ADAPTIVE))),
  png(`${ICONS}/android-monochrome.png`, draw(stencilSvg(ADAPTIVE))),
  png(`${ICONS}/splash.png`, draw(iconSvg(WHOLE))),
  // Black tyres would be lost on a black screen.
  png(`${ICONS}/splash-dark.png`, draw(iconSvg({ ...WHOLE, tyre: '#49515C' }))),
  png(
    `${ICONS}/notification.png`,
    draw(stencilSvg({ size: 96, zoom: 1.08, ground: 964, plain: true })),
  ),
  title('title', '#15181D'),
  title('title-night', '#FFFFFF'),
  png(`${WEB}/favicon-16.png`, cut(16, dots())),
  ...[32, 48, 96].map((size) =>
    png(
      `${WEB}/favicon-${size}.png`,
      cut(
        size,
        iconSvg({ ...CLOSE, size, paper: YELLOW, plain: size < 48, badge: size < 96 ? 1.2 : 1 }),
      ),
    ),
  ),
])
const small = await draw(iconSvg({ ...CLOSE, size: 256, paper: YELLOW }))
  .webp({ quality: 88 })
  .toBuffer()
writeFileSync(
  at('apps/cloudflare/workers/api/src/icon.generated.ts'),
  `// Written by scripts/app-icons/build.mjs. The app icon, 256 px square, as WebP.\nexport const ICON =\n  '${small.toString('base64')}'\n`,
)
console.log(`icons written, ${small.length} bytes for the web pages`)
