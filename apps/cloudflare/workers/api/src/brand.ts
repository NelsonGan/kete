/** The design board's colours and mark, for the few pages and the one email sent from here. */
export const BRAND = {
  canvas: '#EDEFF2',
  card: '#FFFFFF',
  ink: '#15181D',
  ink2: '#565E68',
  yellow: '#FFCB05',
  line: '#E3E6EA',
  night: { canvas: '#0D0F12', card: '#1B1F25', ink: '#F3F5F7', ink2: '#A9B1BB', line: '#2D333B' },
} as const

export const FONT = "'Mona Sans', -apple-system, system-ui, 'Segoe UI', Roboto, sans-serif"

export const escapeHtml = (text: string): string =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  )

/** The app icon: the dial at its smallest, thirteen ticks and a needle. */
export function iconSvg(size: number): string {
  const ticks = Array.from({ length: 13 }, (_, i) => {
    const angle = Math.PI + (i / 12) * (Math.PI / 2)
    const long = i % 6 === 0
    const [from, to] = [long ? 46 : 51, 62]
    const point = (r: number) =>
      `${(80 + r * Math.cos(angle)).toFixed(1)} ${(80 + r * Math.sin(angle)).toFixed(1)}`
    return `M${point(from)}L${point(to)}`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="Kete"><rect width="100" height="100" rx="24" fill="${BRAND.yellow}"/><path d="${ticks}" stroke="${BRAND.ink}" stroke-width="3" stroke-linecap="round" opacity=".9"/><path d="M80 80 47 47" stroke="${BRAND.ink}" stroke-width="6" stroke-linecap="round"/><circle cx="78" cy="78" r="10" fill="${BRAND.ink}"/></svg>`
}
