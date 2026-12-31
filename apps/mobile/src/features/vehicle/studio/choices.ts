import {
  BIKE_CARRIERS,
  CARRIERS,
  type Custom,
  customKey,
  FINISHES,
  SPOILERS,
  STANCES,
  STRIPES,
  TINTS,
  type Vehicle,
  WHEELS,
} from '@kete/shared'
import type { IconName } from '@/ui'
import type { Shot } from '@/ui/car/CarView'
import type { Geometry } from '@/ui/car/format'

export type Part = 'looks' | 'paint' | 'wheels' | 'roof' | 'stripes' | 'tint' | 'stance' | 'extras'

export const PART_ICONS: Record<Part, IconName> = {
  looks: 'magic-wand-fill',
  paint: 'paint-brush-broad-fill',
  wheels: 'tire-fill',
  roof: 'car-profile-fill',
  stripes: 'road-horizon-fill',
  tint: 'sun-fill',
  stance: 'arrows-vertical-fill',
  extras: 'package-fill',
}

const CAR: readonly Part[] = [
  'looks',
  'paint',
  'wheels',
  'roof',
  'stripes',
  'tint',
  'stance',
  'extras',
]
/** A motorcycle has no roof or windows to change. */
const BIKE: readonly Part[] = ['looks', 'paint', 'wheels', 'extras']

export const partsOf = (kind: Vehicle['kind']) => (kind === 'car' ? CAR : BIKE)

const BLACK = '#22262C'
const WHITE = '#F4F4F2'
const GOLD = '#C8A24A'
const RED = '#C8202A'
const YELLOW = '#FFC21A'

export const RIM_COLOURS = {
  silver: '#C9CED6',
  graphite: '#5A616B',
  black: BLACK,
  white: WHITE,
  gold: GOLD,
  bronze: '#8A5A34',
  red: RED,
  blue: '#2459C4',
} as const
export const BRAKE_COLOURS = {
  red: RED,
  yellow: YELLOW,
  orange: '#F0701F',
  blue: '#2459C4',
  green: '#1F7A4D',
} as const
export const ROOF_COLOURS = {
  black: BLACK,
  white: WHITE,
  silver: '#C9CED6',
  graphite: '#5A616B',
  red: RED,
  blue: '#2459C4',
  brown: '#7A5A42',
} as const
export const STRIPE_COLOURS = {
  white: WHITE,
  black: BLACK,
  silver: '#C9CED6',
  red: RED,
  orange: '#F0701F',
  yellow: YELLOW,
  blue: '#2459C4',
  green: '#1F7A4D',
} as const

/** Black on a light paint and white on a dark one, so a stripe always shows. */
export function against(paint: string): string {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => Number.parseInt(paint.slice(i, i + 2), 16))
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.55 ? BLACK : WHITE
}

export const LOOKS = ['street', 'track', 'touring', 'retro', 'stealth', 'trail'] as const
export const BIKE_LOOKS = ['gold', 'street', 'stealth', 'courier', 'classic'] as const
export type Look = (typeof LOOKS)[number] | (typeof BIKE_LOOKS)[number]

/** A whole set of choices that go together. The owner's paint is never one of them. */
export function lookOf(look: Look, { kind, paint }: Pick<Vehicle, 'kind' | 'paint'>): Custom {
  if (kind === 'motorcycle') {
    if (look === 'gold') return { finish: 'metallic', rim: GOLD }
    if (look === 'street') return { rim: RED }
    if (look === 'courier') return { rim: BLACK, carrier: 'topbox' }
    if (look === 'classic') return { rim: RIM_COLOURS.silver, carrier: 'basket' }
    return { finish: 'matte', rim: BLACK }
  }
  const line = against(paint)
  switch (look) {
    case 'track':
      return {
        wheel: 'split',
        rim: RIM_COLOURS.graphite,
        brake: YELLOW,
        stripe: 'twin',
        stripe_paint: line,
        stance: 'low',
        spoiler: 'wing',
      }
    case 'touring':
      return { finish: 'metallic', wheel: 'mesh', rim: GOLD, tint: 'bronze', stance: 'low' }
    case 'retro':
      return {
        wheel: 'dish',
        stripe: 'lower',
        stripe_paint: line === WHITE ? '#F1E9D6' : '#7A5A42',
      }
    case 'stealth':
      return { finish: 'matte', roof: BLACK, wheel: 'turbine', rim: BLACK, tint: 'dark' }
    case 'trail':
      return {
        wheel: 'steel',
        rim: BLACK,
        stripe: 'side',
        stripe_paint: line,
        stance: 'high',
        carrier: 'box',
      }
    default:
      return { wheel: 'five', rim: BLACK, brake: RED, tint: 'dark', stance: 'low', spoiler: 'lip' }
  }
}

/** Leaves out what has no place on this vehicle. */
export function only(custom: Custom, fits: (word: string) => boolean): Custom {
  const { spoiler, carrier, ...rest } = custom
  return {
    ...rest,
    ...(spoiler && fits(spoiler) ? { spoiler } : {}),
    ...(carrier && fits(carrier) ? { carrier } : {}),
  }
}

const any = <T>(list: readonly T[], random: () => number): T =>
  list[Math.min(list.length - 1, Math.floor(random() * list.length))] as T

/**
 * A new mix. Two or three things stand out and the rest is left alone, because
 * everything at once looks like nothing in particular.
 */
export function shuffle(
  { kind, paint }: Pick<Vehicle, 'kind' | 'paint'>,
  random: () => number = Math.random,
): Custom {
  const some = (chance: number) => random() < chance
  const rim = any(Object.values(RIM_COLOURS), random)
  if (kind === 'motorcycle')
    return {
      rim,
      ...(some(0.6) ? { finish: any(FINISHES, random) } : {}),
      ...(some(0.3) ? { carrier: any(BIKE_CARRIERS, random) } : {}),
    }
  const stripe = some(0.45)
  return {
    wheel: any(WHEELS, random),
    rim,
    ...(some(0.4) ? { brake: any(Object.values(BRAKE_COLOURS), random) } : {}),
    ...(some(0.5) ? { finish: any(FINISHES, random) } : {}),
    ...(stripe ? { stripe: any(STRIPES, random), stripe_paint: against(paint) } : {}),
    ...(!stripe && some(0.5) ? { roof: against(paint) } : {}),
    ...(some(0.4) ? { tint: any(TINTS, random) } : {}),
    ...(some(0.6) ? { stance: any(STANCES, random) } : {}),
    ...(some(0.4) ? { spoiler: any(SPOILERS, random) } : {}),
    ...(some(0.2) ? { carrier: any(CARRIERS, random) } : {}),
  }
}

export type Coat = Pick<Vehicle, 'paint' | 'custom'>

/**
 * What there is to save. The colour is free, and so is taking a look off. Any other look can
 * be tried by everybody and is kept with Pro, which the API holds to as well.
 */
export function changesOf(saved: Coat, now: Coat, pro: boolean) {
  const restyled = customKey(saved.custom) !== customKey(now.custom)
  return {
    repainted: saved.paint !== now.paint,
    restyled,
    locked: restyled && now.custom !== null && !pro,
  }
}

const FRONT: Shot = { turn: 34, pitch: 7 }

function standing(
  part: Part,
  model: Pick<Geometry, 'wheels' | 'width' | 'kind'>,
  word?: string,
): Shot {
  const wheel = model.wheels[1]
  switch (part) {
    case 'wheels':
      return wheel
        ? {
            turn: model.kind === 'cycle' ? 10 : 16,
            pitch: 2,
            zoom: model.kind === 'cycle' ? 1.7 : 2.4,
            // From a little over it, which leaves it under the bar.
            at: [wheel.x, wheel.y + 190, model.kind === 'cycle' ? 0 : model.width / 2],
          }
        : FRONT
    case 'roof':
      return { turn: 38, pitch: 19 }
    case 'stripes':
      return word === 'twin' || word === 'offset' ? { turn: 48, pitch: 15 } : { turn: 22, pitch: 5 }
    case 'tint':
      return { turn: 30, pitch: 12 }
    case 'stance':
      return { turn: 0 }
    case 'extras':
      if (word === 'lip' || word === 'wing') return { turn: -146, pitch: 12 }
      if (word === 'topbox') return { turn: -32, pitch: 6 }
      return { turn: 34, pitch: 12 }
    default:
      return FRONT
  }
}

/** Where to stand to see what is being changed. */
export function shotOf(...asked: Parameters<typeof standing>): Shot {
  const shot = standing(...asked)
  // A motorcycle is as tall as it is long, and its mirrors would be behind the bar.
  return asked[1].kind === 'cycle' && !shot.zoom ? { ...shot, zoom: 0.86 } : shot
}
