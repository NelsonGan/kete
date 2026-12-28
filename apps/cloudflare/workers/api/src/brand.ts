/** The design board's colours and the mark, for the few pages and the one email sent from here. */
export const BRAND = {
  canvas: '#EDEFF2',
  card: '#FFFFFF',
  ink: '#15181D',
  ink2: '#565E68',
  yellow: '#FFCB05',
  line: '#E3E6EA',
  needle: '#F0562B',
  night: { canvas: '#0D0F12', card: '#1B1F25', ink: '#F3F5F7', ink2: '#A9B1BB', line: '#2D333B' },
} as const

export const FONT = "'Mona Sans', -apple-system, system-ui, 'Segoe UI', Roboto, sans-serif"

export const escapeHtml = (text: string): string =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  )

// The same paths as `scripts/app-icons/build.mjs`.
const NEEDLE = 'M37.8 48.6 77.3 17.7A2.1 2.1 0 0 1 80.2 20.600L49.8 60Z'
const LETTER =
  'M22.5 15H34.500A4 4 0 0 1 38.5 19V43.500A13 13 0 0 1 55.2 58.300L69.6 73.700A4 4 0 0 1 69.4 79.400L60.2 88A4 4 0 0 1 54.5 87.800L38.5 70.700V85A4 4 0 0 1 34.5 89H22.500A4 4 0 0 1 18.5 85V19A4 4 0 0 1 22.5 15Z'

/** The app icon: the k of the wordmark, with a gauge needle for its arm. */
export function iconSvg(size: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="Kete"><rect width="100" height="100" rx="24" fill="${BRAND.yellow}"/><path fill="${BRAND.needle}" d="${NEEDLE}"/><path fill="${BRAND.ink}" d="${LETTER}"/><circle cx="42.5" cy="56" r="4.6" fill="${BRAND.yellow}"/></svg>`
}
