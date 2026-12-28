// Draws the app icon, splash and notification icon from the design board's dial.
//   node scripts/app-icons/build.mjs
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const OUT = new URL('../../apps/mobile/assets/icons/', import.meta.url)
const INK = '#15181D'
const YELLOW = '#FFCB05'
const NIGHT = '#1B1F25'

const OFF =
  'M41.5 30.4L49.4 40.7M48 26L54.5 37.3M55 22.6L60 34.6M62.5 20L65.8 32.6M70.2 18.5L71.9 31.4M78 18L78 31'
const ON =
  'M18 78L31 78M18.5 70.2L31.4 71.9M20 62.5L32.6 65.8M22.6 55L34.6 60M26 48L37.3 54.5M30.4 41.5L40.7 49.4M35.6 35.6L44.8 44.8'

/** The dial in its 100-unit square: ticks, needle, hub. */
const dial = ({ on, off, needle, eye }) => `
  <g fill="none" stroke-width="5" stroke-linecap="round">
    <path d="${OFF}" stroke="${off}"/><path d="${ON}" stroke="${on}"/>
  </g>
  <g transform="translate(78 78) rotate(-134.4)">
    <path fill="${needle}" d="M-15.500 -3.2L38 -1.4a1.4 1.4 0 0 1 0 2.8L-15.500 3.2a3.200 3.200 0 0 1 0 -6.400Z"/>
  </g>
  <circle cx="78" cy="78" r="10" fill="${needle}"/><circle cx="78" cy="78" r="3.200" fill="${eye}"/>`

const day = dial({ on: INK, off: 'rgba(21,24,29,.27)', needle: INK, eye: YELLOW })
const night = dial({ on: YELLOW, off: 'rgba(255,255,255,.22)', needle: YELLOW, eye: NIGHT })
const mono = (color, eye) =>
  dial({ on: color, off: color.replace('1)', '.35)'), needle: color, eye })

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
  write('icon.png', square(1024, YELLOW, day), 1024, true),
  write('icon-dark.png', square(1024, null, night), 1024),
  write('icon-tinted.png', square(1024, null, mono(white, '#000')), 1024),
  // Android crops an adaptive icon to its middle two thirds.
  write('android-foreground.png', square(1024, null, day, 0.62), 1024),
  write('android-monochrome.png', square(1024, null, mono(white, 'rgba(0,0,0,0)'), 0.62), 1024),
  write('splash.png', square(1024, null, day, 0.9), 1024),
  write('splash-dark.png', square(1024, null, night, 0.9), 1024),
  write('notification.png', square(96, null, mono(white, 'rgba(0,0,0,0)')), 96),
])
console.log('icons written')
