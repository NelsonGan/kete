import { ICON } from './icon.generated.ts'

/** The design board's colours and the mark, for the few pages and the one email sent from here. */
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

/** The app icon, with its corners cut. */
export function iconSvg(size: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="Kete"><clipPath id="k"><rect width="100" height="100" rx="22.5"/></clipPath><image width="100" height="100" clip-path="url(#k)" href="data:image/webp;base64,${ICON}"/></svg>`
}
