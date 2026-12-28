import { colors, facePalette, groupTile } from '../../../mobile/src/theme/tokens.ts'

const FACES = ['kuning', 'malam', 'perak', 'jalan'] as const

const roles = (scheme: 'light' | 'dark') =>
  Object.entries(colors[scheme])
    .map(([role, value]) => `--${role}:${value}`)
    .join(';')

const faces = (scheme: 'light' | 'dark') =>
  FACES.map((face) => {
    const p = facePalette(face, scheme)
    return `[data-face=${face}]{--panel:${p.panel};--p-ink:${p.ink};--p-ink2:${p.ink2};--p-off:${p.off};--p-on:${p.on};--p-needle:${p.needle};--p-chip:${p.chip}}`
  }).join('')

/** The app's own colours, by day and by night, straight out of its tokens. */
export const themeCss = (): string =>
  `:root{color-scheme:light dark;${roles('light')}}${faces('light')}` +
  `@media(prefers-color-scheme:dark){:root{${roles('dark')}}${faces('dark')}}` +
  Object.entries(groupTile)
    .map(([group, t]) => `.tile.${group}{background:${t.background};color:${t.ink}}`)
    .join('')

export const panelColor = (scheme: 'light' | 'dark') => facePalette('kuning', scheme).panel
