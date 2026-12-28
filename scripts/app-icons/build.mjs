// Draws the app icon, splash and notification icon.
//   node scripts/app-icons/build.mjs
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const OUT = new URL('../../apps/mobile/assets/icons/', import.meta.url)
const INK = '#15181D'
const YELLOW = '#FFCB05'
const NIGHT = '#1B1F25'

const NEEDLE = '#F0562B'

/**
 * The k of the wordmark with a gauge needle for its arm, in a 100-unit square.
 * `apps/cloudflare/workers/api/src/brand.ts` has the same paths.
 */
const mark = ({ letter, needle, eye }) => `
  <path fill="${needle}" d="M37.8 48.6 77.3 17.7A2.1 2.1 0 0 1 80.2 20.600L49.8 60Z"/>
  <path fill="${letter}" d="M22.5 15H34.500A4 4 0 0 1 38.5 19V43.500A13 13 0 0 1 55.2 58.300L69.6 73.700A4 4 0 0 1 69.4 79.400L60.2 88A4 4 0 0 1 54.5 87.800L38.5 70.700V85A4 4 0 0 1 34.5 89H22.500A4 4 0 0 1 18.5 85V19A4 4 0 0 1 22.5 15Z"/>
  <circle cx="42.5" cy="56" r="4.6" fill="${eye}"/>`

const day = mark({ letter: INK, needle: NEEDLE, eye: YELLOW })
const night = mark({ letter: YELLOW, needle: NEEDLE, eye: NIGHT })
const mono = (color, eye) => mark({ letter: color, needle: color.replace('1)', '.6)'), eye })

const square = (size, background, inner, scale = 1) => {
  // Scaled about the drawing's own middle, which sits left of the hub.
  const shift = 50 - 50 * scale
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">${
      background ? `<rect width="100" height="100" fill="${background}"/>` : ''
    }<g transform="translate(${shift} ${shift}) scale(${scale})">${inner}</g></svg>`,
  )
}
const write = (name, svg, size, flat = false) => {
  const image = sharp(svg, { density: 300 }).resize(size, size)
  return (flat ? image.flatten().removeAlpha() : image)
    .png()
    .toFile(fileURLToPath(new URL(name, OUT)))
}

const white = 'rgba(255,255,255,1)'
await Promise.all([
  write('icon.png', square(1024, YELLOW, day, 0.9), 1024, true),
  write('icon-dark.png', square(1024, null, night, 0.9), 1024),
  write('icon-tinted.png', square(1024, null, mono(white, '#000'), 0.9), 1024),
  // Android crops an adaptive icon to its middle two thirds.
  write('android-foreground.png', square(1024, null, day, 0.66), 1024),
  write('android-monochrome.png', square(1024, null, mono(white, 'rgba(0,0,0,0)'), 0.66), 1024),
  write('splash.png', square(1024, null, day, 0.8), 1024),
  write('splash-dark.png', square(1024, null, night, 0.8), 1024),
  write('notification.png', square(96, null, mono(white, 'rgba(0,0,0,0)')), 96),
])
console.log('icons written')
