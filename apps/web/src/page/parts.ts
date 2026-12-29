import { type IconName, icons } from '../../../mobile/src/ui/icons.generated.ts'
import { DIAL, dialTicks, labelAt, NEEDLE, needleTurn } from '../dial.ts'

export const attribute = (text: string): string =>
  text.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c,
  )

export const icon = (name: string): string => {
  const d = icons[name as IconName]
  if (!d) throw new Error(`No icon called ${name}`)
  return `<svg class="icon" viewBox="0 0 256 256" aria-hidden="true"><path d="${d}"/></svg>`
}

/** The name with three ticks off the dial, as in the app's `Logo.tsx`. */
export const logo = (): string =>
  `<span class="logo"><span>kete</span><svg viewBox="2 -1.2 95 41.7" aria-hidden="true"><g transform="translate(84 17.5)">${[-78, -45, -12].map((turn) => `<path transform="rotate(${turn})" d="M7.5 0h5.5"/>`).join('')}</g></svg></span>`

const APPLE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg>`
const PLAY = `<svg viewBox="36 8 216 240" aria-hidden="true"><path fill="#4285F4" d="M52 21Q48 25 48 32v192q0 7 4 11l107-107Z"/><path fill="#EA4335" d="M52 21q8-9 20-3l125 72-38 38Z"/><path fill="#34A853" d="M52 235q8 9 20 3l125-72-38-38Z"/><path fill="#FBBC04" d="m197 90 43 24q16 14 0 28l-43 24-38-38Z"/></svg>`

export const DISCORD = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.32 4.37a19.8 19.8 0 00-4.89-1.52.07.07 0 00-.08.04c-.21.38-.45.86-.61 1.25a18.27 18.27 0 00-5.48 0 12.6 12.6 0 00-.62-1.25.08.08 0 00-.08-.04 19.74 19.74 0 00-4.89 1.52.07.07 0 00-.03.03C1.16 8.7.35 12.9.74 17.05a.08.08 0 00.03.06 19.9 19.9 0 005.99 3.03.08.08 0 00.09-.03c.46-.63.87-1.3 1.23-2a.08.08 0 00-.04-.11 13.1 13.1 0 01-1.87-.89.08.08 0 01-.01-.13c.13-.09.25-.19.37-.28a.08.08 0 01.08-.01c3.93 1.79 8.18 1.79 12.06 0a.08.08 0 01.08.01c.12.1.24.19.37.28a.08.08 0 010 .13 12.3 12.3 0 01-1.87.89.08.08 0 00-.04.11c.36.7.78 1.37 1.23 2a.08.08 0 00.09.03 19.84 19.84 0 006-3.03.08.08 0 00.03-.06c.47-4.8-.79-8.97-3.32-12.65a.06.06 0 00-.03-.03zM8.02 14.57c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.96 2.42-2.16 2.42zm7.98 0c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.95 2.42-2.16 2.42z"/></svg>`

/** Both stores, each with a badge. Not links until there is a page to open. */
export const stores = ([apple, google]: [string, string], badge: string): string =>
  `<ul class="stores">${[
    [APPLE, apple, 'App Store'],
    [PLAY, google, 'Google Play'],
  ]
    .map(
      ([mark, line, name]) =>
        `<li>${mark}<div><small>${line}</small> <b lang="en">${name}</b></div> <span>${badge}</span></li>`,
    )
    .join('')}</ul>`

/** The app icon and kete.my, for the top of a page. */
export const titleBanner = (day: string, night: string): string =>
  `<picture><source srcset="${night}" media="(prefers-color-scheme:dark)"><img class="title-banner" src="${day}" width="1016" height="256" alt="kete.my"></picture>`

export function dial(value: number, labels: string[]): string {
  const { on, off } = dialTicks(value)
  const text = labels.map((label, i) => {
    const [x, y] = labelAt((i + 1) / (labels.length + 1))
    return `<text x="${x}" y="${y}" dy="2">${label}</text>`
  })
  return `<svg class="dial" viewBox="0 0 ${DIAL.width} ${DIAL.height}" aria-hidden="true"><path class="off" d="${off}"/><path class="on" d="${on}"/>${text.join('')}<g class="needle" style="transform:${needleTurn(value)}"><path d="${NEEDLE}"/></g></svg>`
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
