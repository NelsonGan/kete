// The back of a car with a P sticker and the name on its plate, as SVG. Everything
// build.mjs writes is this one drawing, nearer or further away, except the 16 px favicon,
// which build.mjs puts down by hand: change that with it.
//
// It is the small hatchback everyone in Malaysia learnt to drive in, with no badge and no
// model name on it: keep it that way. It is drawn around the middle of the car, with the
// ground at 0 and up being negative.

const YELLOW = '#FFCB05'
const INK = '#15181D'
const PAINT = '#F7F8FA'
const RED = '#E5281E'

// The letters on a cell 100 tall, in strokes of 15.
const K = [45, 'M0 0H15V33L28.500 0H45L26.500 46L45 100H29L15 64V100H0Z']
const E = [42, 'M0 0H41V15H15V40H35V55H15V85H42V100H0Z']
const T = [43, 'M0 0H43V15H29V100H14V15H0Z']
const DOT = [15, 'M0 85H15V100H0Z']
const M = [52, 'M0 0H17L26 46L35 0H52V100H38V42L30 82H22L14 42V100H0Z']
const Y = [46, 'M0 0H16L23 34L30 0H46L30.500 58V100H15.500V58Z']
/** The plate has room for the name. The banner carries the address. */
const NAME = [K, E, T, E]
const ADDRESS = [K, E, T, E, DOT, M, Y]

const BODY =
  'M106 -828C169 -826 240 -821 275 -813C294 -809 300 -796 311 -780C322 -763 333 -736 342 -714C351 -692 359 -669 366 -647C372 -625 376 -603 382 -581C388 -559 395 -537 399 -514C404 -492 405 -465 409 -448C412 -434 419 -426 423 -415C428 -404 432 -396 435 -382C438 -368 439 -352 440 -332C441 -310 440 -282 439 -249L433 -133H-433L-439 -249C-440 -282 -441 -310 -440 -332C-439 -352 -438 -368 -435 -382C-432 -396 -428 -404 -423 -415C-419 -426 -412 -434 -409 -448C-405 -465 -404 -492 -399 -514C-395 -537 -388 -559 -382 -581C-376 -603 -372 -625 -366 -647C-359 -669 -351 -692 -342 -714C-333 -736 -322 -763 -311 -780C-300 -796 -294 -809 -275 -813C-240 -821 -169 -826 -106 -828C-42 -831 42 -831 106 -828Z'
const GLASS =
  'M194 -755C226 -755 259 -757 277 -752C291 -748 292 -736 295 -723C305 -680 318 -615 324 -548H-324C-318 -615 -305 -680 -295 -723C-292 -736 -291 -748 -277 -752C-259 -757 -226 -755 -194 -755C-115 -756 115 -756 194 -755Z'
/** Tall and curved, from the roof down beside the glass. */
const LAMP =
  'M289 -719C293 -739 319 -711 332 -695C345 -678 362 -643 370 -617C379 -592 383 -568 385 -540C387 -512 387 -466 385 -448C384 -440 378 -436 370 -433C358 -429 322 -416 313 -426C303 -435 314 -466 313 -491C312 -517 309 -544 305 -578C301 -616 284 -700 289 -719Z'
const P = 'M-35 52V-40H3A32 32 0 0 1 3 24H-35'

const box = (x, y, w, h, r, fill, more = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${more}/>`
/** The same on both sides. */
const pair = (shape) => `${shape}<g transform="scale(-1 1)">${shape}</g>`

/** Text around the point `x`, `y`, with letters `cap` tall and `gap` between them. */
function letters(text, x, y, cap, gap, fill) {
  const scale = cap / 100
  const width = text.reduce((sum, [w]) => sum + w + gap, -gap) * scale
  let at = 0
  const paths = text.map(([w, d]) => {
    const path = `<path transform="translate(${at})" d="${d}"/>`
    at += w + gap
    return path
  })
  // The stroke rounds the corners by as much as a press would.
  return `<g transform="translate(${x - width / 2} ${y - cap / 2}) scale(${scale})" fill="${fill}" stroke="${fill}" stroke-width="3" stroke-linejoin="round">${paths.join('')}</g>`
}

const sticker = (size) =>
  `<g transform="translate(-182 -654) scale(${size})">${box(-74, -74, 148, 148, 18, '#fff')}${box(-64, -64, 128, 128, 12, RED)}<path d="${P}" fill="none" stroke="#fff" stroke-width="23" stroke-linejoin="round"/></g>`

/**
 * The car. `near` is for a picture that cuts it off above the wheels: the body runs on
 * past the edge. `plain` leaves off what turns to mud in a small picture.
 */
function car({ near = false, plain = false, tyre = INK, badge = 1 }) {
  return [
    near
      ? ''
      : `<ellipse rx="470" ry="26" opacity=".2"/>${pair(box(306, -200, 112, 200, 26, tyre))}`,
    pair(
      `<ellipse cx="416" cy="-566" rx="54" ry="35" fill="${PAINT}" stroke="${INK}" stroke-width="7"/>`,
    ),
    `<path d="${BODY}" fill="${PAINT}"/>`,
    near ? box(-440, -300, 880, 900, 0, PAINT) : '',
    `<path d="${GLASS}" fill="#1B2733"/>`,
    plain ? '' : '<path d="M-137 -755H-9L-106 -581H-264Z" fill="#fff" opacity=".16"/>',
    plain
      ? ''
      : '<path d="M-317 -456Q-299 -319 -220 -317H220Q299 -319 317 -456" fill="none" stroke="#9FA4AB" stroke-width="6" stroke-linecap="round"/>',
    pair(
      `<path d="${LAMP}" fill="${RED}" stroke="#8E0F0F" stroke-width="7" stroke-linejoin="round"/>${plain ? '' : box(324, -544, 54, 83, 13, '#FFE9E4')}`,
    ),
    sticker(badge),
    box(-160, -310, 320, 128, 20, '#0B0C0E', 'stroke="#C9CED4" stroke-width="5"'),
    plain ? '' : letters(NAME, 0, -246, 74, 15, '#fff'),
  ].join('')
}

const svg = (width, height, inside) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${inside}</svg>`

/**
 * The car in a square. `zoom` is how large it is on a square of 1024 and `ground` how far
 * down that square it stands. No `paper`, no background.
 */
export function iconSvg({ size = 1024, zoom, ground, paper, ...look }) {
  const fit = size / 1024
  return svg(
    size,
    size,
    `${paper ? `<rect width="100%" height="100%" fill="${paper}"/>` : ''}<g transform="scale(${fit}) translate(512 ${ground}) scale(${zoom})">${car(look)}</g>`,
  )
}

/** One colour, for Android: the car with its glass, lamps and plate cut out. */
export function stencilSvg({ size = 1024, zoom, ground, near = false, plain = false }) {
  const cut = '#000'
  const cuts = [
    `<path d="${GLASS}" fill="${cut}"/>`,
    pair(`<path d="${LAMP}" fill="${cut}"/>`),
    box(-160, -310, 320, 128, 20, cut),
    plain
      ? ''
      : `<g transform="translate(-182 -654)">${box(-74, -74, 148, 148, 18, '#fff')}<path d="${P}" fill="none" stroke="${cut}" stroke-width="23" stroke-linejoin="round"/></g>${letters(NAME, 0, -246, 74, 15, '#fff')}`,
  ]
  const at = `scale(${size / 1024}) translate(512 ${ground}) scale(${zoom})`
  const body = `${near ? box(-440, -300, 880, 900, 0, '#fff') : pair(box(306, -200, 112, 200, 26, '#fff'))}<path d="${BODY}" fill="#fff"/>${pair('<ellipse cx="416" cy="-566" rx="54" ry="35" fill="#fff"/>')}`
  return svg(
    size,
    size,
    `<mask id="m"><g transform="${at}">${body}${cuts.join('')}</g></mask><rect width="100%" height="100%" fill="#fff" mask="url(#m)"/>`,
  )
}

/**
 * The app icon beside the address, for where the name is a title. The white edge keeps the
 * icon a shape of its own on a page as yellow as it is. `ink` is what the address is in.
 */
export const titleSvg = ({ ink, ...look }) =>
  svg(
    800,
    256,
    `${box(4, 4, 248, 248, 58, '#fff')}<clipPath id="c">${box(11, 11, 234, 234, 51, '#000')}</clipPath><g clip-path="url(#c)">${box(11, 11, 234, 234, 0, YELLOW)}<g transform="translate(11 11) scale(${234 / 1024}) translate(512 ${look.ground}) scale(${look.zoom})">${car(look)}</g></g>${letters(ADDRESS, 548, 128, 132, 15, ink)}`,
  )
