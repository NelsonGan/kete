/**
 * What an owner changed on the drawing of their vehicle, beyond its paint.
 *
 * Every value is a word from a list below or a colour, `#RRGGBB`. A key that is
 * missing is as the factory made it. The server and an older app keep a key or a
 * word they do not know, so what a newer phone chose is never lost by them.
 */
export interface Custom {
  finish?: string
  roof?: string
  stripe?: string
  stripe_paint?: string
  wheel?: string
  rim?: string
  brake?: string
  tint?: string
  stance?: string
  spoiler?: string
  carrier?: string
}

/** In the order they are shown. Each list leaves out the factory's own. */
export const FINISHES = ['metallic', 'pearl', 'matte'] as const
export const STRIPES = ['twin', 'offset', 'side', 'slash', 'lower'] as const
export const WHEELS = [
  'five',
  'split',
  'multi',
  'mesh',
  'dish',
  'turbine',
  'aero',
  'steel',
] as const
export const TINTS = ['dark', 'blue', 'purple', 'bronze', 'silver'] as const
export const STANCES = ['low', 'high'] as const
export const SPOILERS = ['lip', 'wing'] as const
export const CARRIERS = ['bars', 'box'] as const
/** What a motorcycle can carry instead. */
export const BIKE_CARRIERS = ['topbox', 'basket'] as const

/** Everything this version can change. */
const KNOWN: readonly string[] = [
  'finish',
  'roof',
  'stripe',
  'stripe_paint',
  'wheel',
  'rim',
  'brake',
  'tint',
  'stance',
  'spoiler',
  'carrier',
] satisfies (keyof Custom)[]

const KEY = /^[a-z_]{1,20}$/
const VALUE = /^#?[A-Za-z0-9_-]{1,24}$/
/** How many it keeps for a newer app. Its own always fit beside them. */
const MOST = 24

/** Keeps what it does not know. Null when nothing is changed. */
export function checkCustom(value: unknown): Record<string, string> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('custom')
  const all = Object.entries(value)
  const out: [string, string][] = []
  for (const [key, word] of all) {
    if (word === null || word === undefined) continue
    if (!KEY.test(key) || typeof word !== 'string' || !VALUE.test(word)) throw new Error('custom')
    out.push([key, word])
  }
  if (out.filter(([key]) => !KNOWN.includes(key)).length > MOST) throw new Error('custom')
  return out.length ? Object.fromEntries(out) : null
}

export type CustomChange = { [K in keyof Custom]?: string | null }

/** With some of it changed. A value of null puts that back as the factory made it. */
export function customise(custom: Custom | null | undefined, change: CustomChange): Custom | null {
  const next = new Map([...Object.entries(custom ?? {}), ...Object.entries(change)])
  const kept = [...next].filter(([, word]) => word)
  return kept.length ? (Object.fromEntries(kept) as Custom) : null
}

/** A whole look in place of what there was. A thing only a newer app can change stays. */
export const restyle = (custom: Custom | null | undefined, look: Custom): Custom | null =>
  customise(custom, { ...Object.fromEntries(KNOWN.map((key) => [key, null])), ...look })

/** What to change in the one to get the other, so that two people can each change their part. */
export function customChange(from: Custom | null | undefined, to: Custom | null): CustomChange {
  // Maps, because a key can be any word, such as one that every object has.
  const [a, b] = [new Map(Object.entries(from ?? {})), new Map(Object.entries(to ?? {}))]
  const keys = [...new Set([...a.keys(), ...b.keys()])].filter((key) => a.get(key) !== b.get(key))
  return Object.fromEntries(keys.map((key) => [key, b.get(key) ?? null]))
}

/** Raised when the drawing of a choice changes, so that pictures kept on a phone are made again. */
const DRAWN = 1

/**
 * A short name for a set of choices, the same whatever order they were made in, for
 * the pictures made of it. Empty for a stock one.
 */
export function customKey(custom: Custom | null | undefined): string {
  const words = Object.entries(custom ?? {})
    .filter(([, word]) => word)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([key, word]) => `${key}=${word}`)
  if (!words.length) return ''
  // Two 32-bit halves: one alone would sooner or later give two looks the same picture.
  let [a, b] = [DRAWN, 0x9e3779b9]
  for (const c of words.join()) {
    a = Math.imul(a ^ c.charCodeAt(0), 0x01000193)
    b = Math.imul(b ^ c.charCodeAt(0), 0x85ebca6b) ^ (b >>> 13)
  }
  return `c${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`
}
