// The number plate the name is written on, as SVG. Everything build.mjs writes is this one
// drawing at another shape or in another light.

// The letters on a cell 100 tall, in strokes of 15.
const K = [45, 'M0 0H15V33L28.500 0H45L26.500 46L45 100H29L15 64V100H0Z']
const E = [42, 'M0 0H41V15H15V40H35V55H15V85H42V100H0Z']
const T = [43, 'M0 0H43V15H29V100H14V15H0Z']
const DOT = [15, 'M0 85H15V100H0Z']
const M = [52, 'M0 0H17L26 46L35 0H52V100H38V42L30 82H22L14 42V100H0Z']
const Y = [46, 'M0 0H16L23 34L30 0H46L30.500 58V100H15.500V58Z']
/** The icon has room for the name. The long plate carries the address. */
const NAME = [K, E, T, E]
export const ADDRESS = [K, E, T, E, DOT, M, Y]

const LIGHT = {
  day: { rim: '#4A5058', edge: '#000000', top: '#24282E', bottom: '#08090B', ink: '#FFFFFF' },
  // Black on black needs an edge, so at night the rim takes the yellow.
  night: { rim: '#FFCB05', edge: '#FFCB05', top: '#24282E', bottom: '#0B0C0E', ink: '#FFFFFF' },
  // iOS lays its own colour over this one, by how light each part is.
  tinted: { rim: '#9A9A9A', edge: '#9A9A9A', top: '#3A3A3A', bottom: '#242424', ink: '#FFFFFF' },
}

/** The text as one group, with its top left corner at 0, 0. */
function letters(text, height, gap) {
  const scale = height / 100
  let x = 0
  const paths = text.map(([width, d]) => {
    const path = `<path transform="translate(${x})" d="${d}"/>`
    x += width + gap
    return path
  })
  return { width: (x - gap) * scale, scale, paths: paths.join('') }
}

const screw = (x, y, r) =>
  `<g transform="translate(${x} ${y})"><circle r="${r * 1.22}" fill="#000" opacity=".55"/><circle r="${r}" fill="url(#screw)"/><path d="M${-r * 0.5} 0H${r * 0.5}M0 ${-r * 0.5}V${r * 0.5}" stroke="#2A2D31" stroke-width="${r * 0.26}" stroke-linecap="round"/></g>`

/**
 * One plate in the middle of a `width` by `height` picture.
 *
 * `plate` is its width and height, `cap` how tall the letters are and `gap` the space
 * between them. `plain` leaves off what turns to mud in a small picture: the screws, the
 * gloss and the shadows. `body` is the paint behind it, and nothing without one.
 */
export function plateSvg({
  width,
  height,
  plate: [w, h],
  cap,
  gap = 11,
  text = NAME,
  light = 'day',
  plain = false,
  shadow = !plain,
  body,
}) {
  const c = LIGHT[light]
  const x = (width - w) / 2
  const y = (height - h) / 2
  const radius = h * 0.15
  const rim = h * (plain ? 0.03 : 0.024)
  const name = letters(text, cap, gap)
  const at = `translate(${(width - name.width) / 2} ${(height - cap) / 2}) scale(${name.scale})`
  // Halfway between the name and the end, but never far from the end.
  const side = Math.min((w - name.width) / 4 + rim * 0.6, h * 0.3)
  const inset = (by) =>
    `x="${x + by}" y="${y + by}" width="${w - by * 2}" height="${h - by * 2}" rx="${radius - by}"`
  // Rounds the corners of the letters by as much as a press would.
  const round = 'stroke-width="2.4" stroke-linejoin="round"'
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<defs>
<linearGradient id="body" x2="0" y2="1"><stop stop-color="#FFD630"/><stop offset=".45" stop-color="#FFCB05"/><stop offset="1" stop-color="#F7BD00"/></linearGradient>
<linearGradient id="face" x2="0" y2="1"><stop stop-color="${c.top}"/><stop offset="1" stop-color="${c.bottom}"/></linearGradient>
<linearGradient id="gloss" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".2"/><stop offset="1" stop-color="#fff" stop-opacity=".03"/></linearGradient>
<linearGradient id="ink" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#E6E9ED"/></linearGradient>
<radialGradient id="screw" cx=".35" cy=".3" r=".8"><stop stop-color="#F4F6F8"/><stop offset="1" stop-color="#7C838C"/></radialGradient>
<clipPath id="in"><rect ${inset(rim * 2)}/></clipPath>
<filter id="soft" x="-20%" y="-30%" width="140%" height="180%"><feGaussianBlur stdDeviation="${h * 0.035}"/></filter>
</defs>
${body ? `<rect width="100%" height="100%" fill="${body === 'yellow' ? 'url(#body)' : body}"/>` : ''}
${shadow ? `<rect ${inset(0)} transform="translate(0 ${h * 0.04})" fill="#5A3A00" opacity=".5" filter="url(#soft)"/>` : ''}
<rect ${inset(0)} fill="${c.edge}"/>
<rect ${inset(rim * 0.5)} fill="${c.rim}"/>
<rect ${inset(rim * (plain ? 1 : 1.3))} fill="url(#face)"/>
${
  plain
    ? ''
    : `<path clip-path="url(#in)" d="M${x} ${y}H${x + w}V${y + h * 0.2}Q${x + w * 0.5} ${y + h * 0.42} ${x} ${y + h * 0.5}Z" fill="url(#gloss)"/>
${screw(x + side, height / 2, h * 0.042)}${screw(x + w - side, height / 2, h * 0.042)}
<g transform="translate(0 ${cap * 0.022}) ${at}" fill="#000" stroke="#000" stroke-width="5" stroke-linejoin="round" opacity=".7">${name.paths}</g>`
}
<g transform="${at}" fill="${plain ? c.ink : 'url(#ink)'}" stroke="${c.ink}" ${round}>${name.paths}</g>
</svg>`
}

/** One colour, for Android: the plate, with the name cut out of it. */
export function stencilSvg({ size, plate: [w, h], cap, gap = 11 }) {
  const name = letters(NAME, cap, gap)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><mask id="m"><rect width="100%" height="100%" fill="#fff"/><g transform="translate(${(size - name.width) / 2} ${(size - cap) / 2}) scale(${name.scale})">${name.paths}</g></mask><rect x="${(size - w) / 2}" y="${(size - h) / 2}" width="${w}" height="${h}" rx="${h * 0.15}" fill="#fff" mask="url(#m)"/></svg>`
}
