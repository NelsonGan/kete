// Puts the number plate (plate.mjs) on every icon, splash and title the app, the website
// and the API's web pages need.
//   node scripts/app-icons/build.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { ADDRESS, plateSvg, stencilSvg } from './plate.mjs'

const at = (path) => fileURLToPath(new URL(`../../${path}`, import.meta.url))
const ICONS = 'apps/mobile/assets/icons'
const TITLES = 'apps/mobile/assets/brand'
const WEB = 'apps/web/public'
const YELLOW = '#FFCB05'

const draw = (svg) => sharp(Buffer.from(svg))
const png = (path, image) => image.png({ compressionLevel: 9 }).toFile(at(path))

/** The plate in the middle of a square, `share` of it wide. */
const square = (size, share, options) =>
  plateSvg({
    width: size,
    height: size,
    plate: [size * share, size * share * 0.544],
    cap: size * share * 0.375,
    ...options,
  })

/** Few pixels to spend: a flat plate from edge to edge, and nothing on it but the name. */
const tiny = (size) =>
  plateSvg({
    width: size,
    height: size,
    plate: [size, size * 0.625],
    cap: size * 0.44,
    gap: 8,
    plain: true,
    body: YELLOW,
  })

/** At 16 px the letters are two to four pixels wide, so each pixel is put down by hand. */
function dots() {
  const rows = [
    '#..#.##.###.##',
    '#..#.#...#..#.',
    '#.#..#...#..#.',
    '##...##..#..##',
    '#.#..#...#..#.',
    '#..#.#...#..#.',
    '#..#.##..#..##',
  ]
  const ink = rows.flatMap((row, y) =>
    [...row].flatMap((dot, x) => (dot === '#' ? `M${x + 1} ${y + 5}h1v1h-1z` : [])),
  )
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="${YELLOW}"/><rect y="3" width="16" height="11" fill="#0B0C0E"/><path d="${ink.join('')}" fill="#fff"/></svg>`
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

/** The long plate with the address on it, for where the name is a title. */
const title = (light) =>
  draw(
    plateSvg({
      width: 1080,
      height: 256,
      plate: [1072, 248],
      cap: 160,
      gap: 24,
      text: ADDRESS,
      light,
      shadow: false,
    }),
  ).webp({ quality: 90, alphaQuality: 100 })

for (const folder of [ICONS, TITLES, WEB]) mkdirSync(at(folder), { recursive: true })
await Promise.all([
  png(`${ICONS}/icon.png`, draw(square(1024, 0.9, { body: 'yellow' })).removeAlpha()),
  png(`${ICONS}/icon-dark.png`, draw(square(1024, 0.9, { light: 'night', shadow: false }))),
  // iOS wants this one with no colour of its own at all.
  png(
    `${ICONS}/icon-tinted.png`,
    draw(square(1024, 0.9, { light: 'tinted', shadow: false }))
      .grayscale()
      .toColourspace('srgb'),
  ),
  // Android crops an adaptive icon to its middle two thirds, often to a circle.
  png(`${ICONS}/android-foreground.png`, draw(square(1024, 0.56))),
  png(
    `${ICONS}/android-monochrome.png`,
    draw(stencilSvg({ size: 1024, plate: [573, 312], cap: 215 })),
  ),
  png(`${ICONS}/splash.png`, draw(square(1024, 0.94))),
  png(`${ICONS}/splash-dark.png`, draw(square(1024, 0.94, { light: 'night', shadow: false }))),
  png(
    `${ICONS}/notification.png`,
    draw(stencilSvg({ size: 96, plate: [94, 58], cap: 40, gap: 8 })),
  ),
  title('day').toFile(at(`${TITLES}/title.webp`)),
  title('night').toFile(at(`${TITLES}/title-night.webp`)),
  png(`${WEB}/favicon-16.png`, cut(16, dots())),
  ...[32, 48, 96].map((size) => png(`${WEB}/favicon-${size}.png`, cut(size, tiny(size)))),
])
const small = await draw(square(256, 0.9, { body: 'yellow' }))
  .webp({ quality: 88 })
  .toBuffer()
writeFileSync(
  at('apps/cloudflare/workers/api/src/icon.generated.ts'),
  `// Written by scripts/app-icons/build.mjs. The app icon, 256 px square, as WebP.\nexport const ICON =\n  '${small.toString('base64')}'\n`,
)
console.log(`icons written, ${small.length} bytes for the web pages`)
