import { type IconName, icons } from '../../../mobile/src/ui/icons.generated.ts'
import { DIAL, dialTicks, labelAt, NEEDLE, needleTurn } from '../dial.ts'

export const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c)

export const icon = (name: string): string => {
  const d = icons[name as IconName]
  if (!d) throw new Error(`No icon called ${name}`)
  return `<svg class="icon" viewBox="0 0 256 256" aria-hidden="true"><path d="${d}"/></svg>`
}

/** The name with three ticks off the dial, as in the app's `Logo.tsx`. */
export const logo = (): string =>
  `<span class="logo"><span>kete</span><svg viewBox="2 -1.2 95 41.7" aria-hidden="true"><g transform="translate(84 17.5)">${[-78, -45, -12].map((turn) => `<path transform="rotate(${turn})" d="M7.5 0h5.5"/>`).join('')}</g></svg></span>`

/** The app icon: the dial at its smallest, thirteen ticks and a needle. */
export function appIcon(): string {
  const ticks = Array.from({ length: 13 }, (_, i) => {
    const angle = Math.PI + (i / 12) * (Math.PI / 2)
    const point = (r: number) =>
      `${(80 + r * Math.cos(angle)).toFixed(1)} ${(80 + r * Math.sin(angle)).toFixed(1)}`
    return `M${point(i % 6 === 0 ? 46 : 51)}L${point(62)}`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="24" fill="#FFCB05"/><path d="${ticks}" stroke="#15181D" stroke-width="3" stroke-linecap="round" opacity=".9"/><path d="M80 80 47 47" stroke="#15181D" stroke-width="6" stroke-linecap="round"/><circle cx="78" cy="78" r="10" fill="#15181D"/></svg>`
}

export function dial(value: number, labels: string[]): string {
  const { on, off } = dialTicks(value)
  const text = labels.map((label, i) => {
    const [x, y] = labelAt((i + 1) / (labels.length + 1))
    return `<text x="${x}" y="${y}" dy="2">${label}</text>`
  })
  return `<svg class="dial" viewBox="0 0 ${DIAL.width} ${DIAL.height}" aria-hidden="true"><path class="off" d="${off}"/><path class="on" d="${on}"/>${text.join('')}<g class="needle" style="transform:${needleTurn(value)}"><path d="${NEEDLE}"/></g></svg>`
}

/** A row of ticks, lit from the left. */
export function ticks(total: number, className = ''): string {
  const step = 6
  let d = ''
  for (let i = 0; i < total; i += 1) d += `M${i * step + 1.5} 1.5V24.5`
  return `<svg class="ticks ${className}" viewBox="0 0 ${(total - 1) * step + 3} 26" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`
}

const FLAG = `<svg class="flag" viewBox="0 0 28 14" aria-hidden="true"><path fill="#fff" d="M0 0h28v14H0z"/><path fill="#C00" d="M0 0h28v1H0zM0 2h28v1H0zM0 4h28v1H0zM0 6h28v1H0zM0 8h28v1H0zM0 10h28v1H0zM0 12h28v1H0z"/><path fill="#010066" d="M0 0h14v8H0z"/><path fill="#FC0" fill-rule="evenodd" d="M6.2 1.2a2.9 2.9 0 1 0 0 5.7 3.25 3.25 0 1 1 0-5.7Z"/><path fill="#FC0" d="M8.6 1.95L8.84 2.98L9.51 2.16L9.29 3.19L10.24 2.74L9.59 3.57L10.65 3.58L9.7 4.05L10.65 4.52L9.59 4.53L10.24 5.36L9.29 4.91L9.51 5.94L8.84 5.12L8.6 6.15L8.36 5.12L7.69 5.94L7.91 4.91L6.96 5.36L7.61 4.53L6.55 4.52L7.5 4.05L6.55 3.58L7.61 3.57L6.96 2.74L7.91 3.19L7.69 2.16L8.36 2.98Z"/></svg>`

/** Black for petrol. White with a lime strip for electric, which CSS picks. */
export const plate = (inside: string): string =>
  `<span class="plate"><span class="strip">${FLAG}<span>MAL</span></span>${inside}</span>`

/** Bars from the plate, as on the app's receipts. Decoration: nothing reads it. */
export function barcode(seed: string): string {
  let x = 0
  let d = ''
  for (let i = 0; i < 64; i += 1) {
    const code = seed.charCodeAt(i % seed.length) + i * 7
    const thick = 1 + (code % 3)
    d += `M${x} 0h${thick}v50h${-thick}Z`
    x += thick + 1 + ((code >> 2) % 3)
  }
  return `<svg class="barcode" viewBox="0 0 ${x} 50" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`
}

/** As in the app: the colour of a tile is the colour of what it names. */
const TILES: Record<string, string> = {
  'gauge-fill': 'fuel',
  'gas-pump-fill': 'fuel',
  'charging-station-fill': 'fuel',
  'road-horizon-fill': 'toll',
  'letter-circle-p-fill': 'toll',
  'wrench-fill': 'care',
  'drop-fill': 'wash',
  'shield-check-fill': 'cover',
  'file-text-fill': 'other',
  'briefcase-fill': 'other',
}

/** `<i>name</i> <b>word</b>`: the tile and its word never part at the end of a line. */
export const say = (text: string): string =>
  text
    .replace(/<i>(.*?)<\/i> <b>([^\s<]+)/g, (_, name: string, word: string) => {
      const tile = `<span class="tile ${TILES[name] ?? 'other'}">${icon(name)}</span>`
      return `<b><span class="keep">${tile}\u00a0${word}</span>`
    })
    .replaceAll('/L', '/\u2060L')
