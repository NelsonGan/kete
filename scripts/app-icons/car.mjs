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
const NAME = [K, E, T, E]
/** kete.my in the headline face (KeteWide-SemiBold), 175 to the em, from its baseline. */
const ADDRESS =
  'M9.3 0V-127.6H34.1V-52.5L45.8 -63L82.2 -93.1H113.9L69.6 -56.5L115.5 0H84.5L58.1 -33.2L51.6 -42L34.1 -27.8V0ZM160.3 1.6Q143.5 1.6 131.2 -4.4Q119 -10.3 112.3 -21Q105.7 -31.7 105.7 -46Q105.7 -61.2 112.4 -72.1Q119.2 -82.9 131.5 -88.8Q143.8 -94.7 160.5 -94.7Q178.5 -94.7 190.8 -88Q203.2 -81.4 209 -69.5Q214.9 -57.6 213.5 -41.1H131.6Q131.9 -33.1 135.6 -27.5Q139.3 -21.9 146 -19Q152.8 -16.1 161.5 -16.1Q171.5 -16.1 178.8 -19.8Q186.2 -23.4 188.1 -29.4H212.6Q210.9 -19.8 203.7 -12.8Q196.5 -5.8 185.3 -2.1Q174.1 1.6 160.3 1.6ZM131.1 -53.7 130 -55.5H189.9L188.5 -53.7Q188.5 -61.4 185.1 -66.8Q181.8 -72.3 175.5 -75Q169.2 -77.7 160.5 -77.7Q151.7 -77.7 145.2 -74.8Q138.8 -71.9 135.2 -66.5Q131.6 -61.1 131.1 -53.7ZM252 0Q240.4 0 234.7 -5.9Q228.9 -11.7 228.9 -23.3V-74.2H210.7V-93.1H228.9V-117.9L253.4 -122.7V-93.1H277V-74.2H253.4V-30.1Q253.4 -25.2 255.6 -23.3Q257.8 -21.3 262.1 -21.3H277V0ZM330.8 1.6Q313.9 1.6 301.7 -4.4Q289.4 -10.3 282.8 -21Q276.1 -31.7 276.1 -46Q276.1 -61.2 282.9 -72.1Q289.6 -82.9 302 -88.8Q314.3 -94.7 330.9 -94.7Q348.9 -94.7 361.3 -88Q373.6 -81.4 379.5 -69.5Q385.3 -57.6 383.9 -41.1H302.1Q302.4 -33.1 306.1 -27.5Q309.8 -21.9 316.5 -19Q323.2 -16.1 332 -16.1Q341.9 -16.1 349.3 -19.8Q356.6 -23.4 358.6 -29.4H383.1Q381.3 -19.8 374.1 -12.8Q367 -5.8 355.8 -2.1Q344.6 1.6 330.8 1.6ZM301.5 -53.7 300.5 -55.5H360.3L358.9 -53.7Q358.9 -61.4 355.6 -66.8Q352.3 -72.3 346 -75Q339.7 -77.7 330.9 -77.7Q322.2 -77.7 315.7 -74.8Q309.2 -71.9 305.6 -66.5Q302.1 -61.1 301.5 -53.7ZM397.6 1.6Q390.4 1.6 387 -1.7Q383.6 -4.9 383.6 -10Q383.6 -14.9 387 -18.1Q390.4 -21.3 397.6 -21.3Q404.9 -21.3 408.4 -18.1Q411.8 -14.9 411.8 -10Q411.8 -4.9 408.4 -1.7Q404.9 1.6 397.6 1.6ZM417.5 0V-93.1H441.5L442.4 -76.3H443.8Q448.3 -85.2 457.2 -90Q466 -94.8 477.4 -94.8Q489.8 -94.8 498.7 -89.3Q507.5 -83.8 511.2 -73.3H512.8Q518 -84.3 527.6 -89.6Q537.2 -94.8 549.5 -94.8Q561.6 -94.8 570.2 -90.2Q578.9 -85.6 583.4 -76.1Q587.8 -66.7 587.8 -52V0H563V-48.6Q563 -57 561 -63.1Q558.9 -69.1 554.2 -72.4Q549.5 -75.8 540.9 -75.8Q533 -75.8 527.2 -72.4Q521.3 -68.9 518.2 -62.8Q515 -56.7 515 -48.5V0H490.2V-47.9Q490.2 -56.7 488.1 -62.9Q486 -69.1 481.1 -72.4Q476.2 -75.8 468.3 -75.8Q460.1 -75.8 454.3 -72.3Q448.5 -68.8 445.5 -62.6Q442.4 -56.5 442.4 -48.5V0ZM592.4 29.2V9.4H604.5Q610.2 9.4 613.9 8.2Q617.6 7 620.1 4.6Q622.6 2.3 624.2 -1L628.1 -8.8V-5.2L583.5 -93.1H610.2L628.8 -51.6L638.8 -29.2H640.1L649.4 -51.6L667.1 -93.1H693L645.6 6.1Q641.7 14.5 636.3 19.6Q630.9 24.7 623.7 26.9Q616.5 29.2 606.9 29.2Z'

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
    1016,
    256,
    `${box(4, 4, 248, 248, 58, '#fff')}<clipPath id="c">${box(11, 11, 234, 234, 51, '#000')}</clipPath><g clip-path="url(#c)">${box(11, 11, 234, 234, 0, YELLOW)}<g transform="translate(11 11) scale(${234 / 1024}) translate(512 ${look.ground}) scale(${look.zoom})">${car(look)}</g></g><path transform="translate(318.7 191.8)" fill="${ink}" d="${ADDRESS}"/>`,
  )
