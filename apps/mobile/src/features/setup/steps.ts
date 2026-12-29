import type { Vehicle } from '@kete/shared'

/** The order of the setup, in one place. How far along each one is comes from here. */
const STEPS = [
  'vehicle',
  'style',
  'garage',
  'tracks',
  'known',
  'quota',
  'reminders',
  'ready',
] as const
export type SetupStep = (typeof STEPS)[number]

export const along = (step: SetupStep): number => (STEPS.indexOf(step) + 1) / STEPS.length

/** Whether any of these fills up with something a BUDI quota covers. */
export const drawsOnQuota = (vehicles: readonly Pick<Vehicle, 'power' | 'grade'>[]): boolean =>
  vehicles.some((v) => v.power !== 'ev' && (v.grade === '95' || v.grade === 'diesel'))

/** Jobs people remember having done, of those a new vehicle is reminded of. */
const REMEMBERED = ['service', 'engine_oil', 'tyres', 'tyre_rear', 'battery']
export const remembered = <T extends { item: string }>(reminders: readonly T[]): T[] =>
  REMEMBERED.flatMap((item) => reminders.find((r) => r.item === item) ?? [])
