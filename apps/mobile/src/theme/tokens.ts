import type { CostGroup, Face } from '@kete/shared'

/**
 * The design board's colours, by what they are for. Asphalt greys and one loud
 * yellow, which is the RON95 nozzle and always means "look here".
 */
export type Scheme = 'light' | 'dark'

const light = {
  canvas: '#EDEFF2',
  card: '#FFFFFF',
  inset: '#F3F5F7',
  fill: '#E3E6EA',
  /** A thing lifted off a `fill` track, such as the chosen side of a switch. */
  raised: '#FFFFFF',
  ink: '#15181D',
  ink2: '#565E68',
  ink3: '#616973',
  /** Decoration only. Too faint to read. */
  ink4: '#A7AEB7',
  line: 'rgba(21,24,29,0.09)',
  cta: '#15181D',
  'on-cta': '#FFFFFF',
  tick: '#15181D',
  'tick-off': '#CBD0D7',
  yellow: '#FFCB05',
  'yellow-tint': '#FFF1C2',
  'yellow-text': '#7A4B00',
  ok: '#0A7A4B',
  'ok-tint': '#DCF2E7',
  bad: '#C42B1B',
  'bad-tint': '#FCE4E1',
  'on-bad': '#FFFFFF',
  info: '#1260CF',
  'info-tint': '#E1EBFC',
  fuel: '#EBA900',
  toll: '#00875A',
  wash: '#1F7AF0',
  care: '#F0562B',
  cover: '#7A4FE0',
  other: '#616973',
  paper: '#FFFFFF',
  'paper-ink': '#1C2026',
  'paper-ink2': '#565E68',
}

export type Role = keyof typeof light

const dark: Record<Role, string> = {
  canvas: '#0D0F12',
  card: '#1B1F25',
  inset: '#262B32',
  fill: '#2D333B',
  raised: '#49515C',
  ink: '#F3F5F7',
  ink2: '#A9B1BB',
  ink3: '#8D95A0',
  ink4: '#59616C',
  line: 'rgba(255,255,255,0.1)',
  cta: '#FFFFFF',
  'on-cta': '#15181D',
  tick: '#F3F5F7',
  'tick-off': '#3C434D',
  yellow: '#FFCB05',
  'yellow-tint': '#3B3009',
  'yellow-text': '#FFD94F',
  ok: '#45CF92',
  'ok-tint': '#12382A',
  bad: '#FF7362',
  'bad-tint': '#46201B',
  'on-bad': '#15181D',
  info: '#74ACFF',
  'info-tint': '#172D4F',
  fuel: '#C78E00',
  toll: '#12A06E',
  wash: '#3D8DF5',
  care: '#EB5E36',
  cover: '#9478F0',
  other: '#8D95A0',
  paper: '#E9ECEF',
  'paper-ink': '#15181D',
  'paper-ink2': '#565E68',
}

export const colors: Record<Scheme, Record<Role, string>> = { light, dark }

/** Ink on yellow is the one pair that is the same by day and by night. */
export const INK = '#15181D'
export const YELLOW = '#FFCB05'
/** The panel behind a pump's digits. Black at any hour, like the real one. */
export const PUMP = '#101317'

export interface FacePalette {
  panel: string
  ink: string
  ink2: string
  /** Ticks past the needle. */
  off: string
  /** Ticks up to the needle. */
  on: string
  needle: string
  hub: string
  /** Buttons and chips sitting on the panel. */
  chip: string
  /** Whether the status bar over it needs dark icons. */
  bright: boolean
}

const onColour = (panel: string, ink2: string, off: string, chip: string): FacePalette => ({
  panel,
  ink: '#FFFFFF',
  ink2,
  off,
  on: '#FFFFFF',
  needle: '#FFFFFF',
  hub: panel,
  chip,
  bright: false,
})

/** By day the panel carries the colour. */
const day: Record<Face, FacePalette> = {
  kuning: {
    panel: YELLOW,
    ink: INK,
    ink2: 'rgba(21,24,29,0.72)',
    off: 'rgba(21,24,29,0.27)',
    on: INK,
    needle: INK,
    hub: YELLOW,
    chip: 'rgba(21,24,29,0.1)',
    bright: true,
  },
  malam: {
    ...onColour(
      '#1B1F25',
      'rgba(255,255,255,0.7)',
      'rgba(255,255,255,0.22)',
      'rgba(255,255,255,0.11)',
    ),
    on: YELLOW,
    needle: YELLOW,
  },
  laut: onColour(
    '#1763E0',
    'rgba(255,255,255,0.9)',
    'rgba(255,255,255,0.34)',
    'rgba(255,255,255,0.17)',
  ),
  perak: {
    panel: '#CDD2D9',
    ink: INK,
    ink2: 'rgba(21,24,29,0.7)',
    off: 'rgba(21,24,29,0.24)',
    on: INK,
    needle: INK,
    hub: '#CDD2D9',
    chip: 'rgba(21,24,29,0.09)',
    bright: true,
  },
  merah: onColour(
    '#D3301F',
    'rgba(255,255,255,0.95)',
    'rgba(255,255,255,0.36)',
    'rgba(255,255,255,0.17)',
  ),
  jalan: onColour(
    '#00694A',
    'rgba(255,255,255,0.82)',
    'rgba(255,255,255,0.32)',
    'rgba(255,255,255,0.15)',
  ),
}

/** By night it goes dark and only the ticks keep the colour, like a cluster at dusk. */
const NIGHT_TICKS: Record<Face, string> = {
  kuning: YELLOW,
  malam: YELLOW,
  laut: '#5C9DFF',
  perak: '#E6E9ED',
  merah: '#FF7362',
  jalan: '#3CCB8A',
}

export function facePalette(face: Face, scheme: Scheme): FacePalette {
  if (scheme === 'light') return day[face]
  const lit = NIGHT_TICKS[face]
  return {
    ...onColour(
      '#1B1F25',
      'rgba(255,255,255,0.7)',
      'rgba(255,255,255,0.2)',
      'rgba(255,255,255,0.11)',
    ),
    on: lit,
    needle: lit,
  }
}

/** A face's own colour, for its swatch. */
export const faceSwatch = (face: Face): string => day[face].panel

/** The five places money goes. Colour names the category and nothing else. */
export const groupRole: Record<CostGroup, Role> = {
  fuel: 'fuel',
  toll: 'toll',
  care: 'care',
  cover: 'cover',
  wash: 'wash',
  other: 'other',
}

/** A tile's fill and the ink that reads on it. The same by night. */
export const groupTile: Record<CostGroup, { background: string; ink: string }> = {
  fuel: { background: YELLOW, ink: INK },
  toll: { background: '#008055', ink: '#FFFFFF' },
  care: { background: '#F0562B', ink: INK },
  cover: { background: '#7A4FE0', ink: '#FFFFFF' },
  wash: { background: '#1763E0', ink: '#FFFFFF' },
  other: { background: '#616973', ink: '#FFFFFF' },
}

export const fonts = {
  text: 'KeteText-Regular',
  bold: 'KeteText-SemiBold',
  wide: 'KeteWide-SemiBold',
  narrow: 'KeteNarrow-Medium',
  narrowBold: 'KeteNarrow-SemiBold',
  /** Numbers on badges: a grade, a kind of charger. */
  number: 'KetePlate-Bold',
  /** What an ordinary number plate is lettered in, and an electric one. */
  plate: 'KetePlate-Road',
  plateEv: 'KetePlate-Electric',
} as const

/** The map, drawn in the same greys as everything else. */
export const mapColors: Record<
  Scheme,
  Record<'ground' | 'road' | 'casing' | 'park' | 'water' | 'label' | 'building', string>
> = {
  light: {
    ground: '#E6EAEE',
    road: '#FFFFFF',
    casing: '#D3D9E0',
    park: '#CFE3D3',
    water: '#BFD8EE',
    label: '#6B747F',
    building: '#DCE1E7',
  },
  dark: {
    ground: '#15191E',
    road: '#2E353E',
    casing: '#15191E',
    park: '#17291F',
    water: '#142A3E',
    label: '#8D95A0',
    building: '#1B2026',
  },
}
