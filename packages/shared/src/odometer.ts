import type { Entry, Vehicle } from './schema.ts'
import { DAY_MS, startOfDate } from './time.ts'

/**
 * Nobody reads the odometer every time, so the app has to know roughly where it
 * is. These estimates fill the gap: a fill saved without a reading still lands
 * in the right place in the logbook, and a service still comes due on time.
 */

export interface Reading {
  at: number
  km: number
}

/** Further than this in a day is a typing mistake, not a drive. */
const MAX_KM_A_DAY = 1_500
/** Until there is anything better: about 13,000 km a year for a car, 9,000 for a motorcycle. */
const DEFAULT_DAILY: Record<Vehicle['kind'], number> = { car: 35, motorcycle: 25 }
/** How far back driving habits count. */
const HABIT_MS = 90 * DAY_MS

export type VehicleOdo = Pick<Vehicle, 'kind' | 'year' | 'start_km' | 'start_at' | 'daily_km'>
type EntryOdo = Pick<Entry, 'at' | 'odo_km' | 'odo_source'>

/** About where the odometer of a vehicle this old is, to the nearest thousand. */
export function kmForAge(kind: Vehicle['kind'], year: number | null, at: number): number {
  // This year's model may well be new.
  if (!year || at < startOfDate(`${year + 1}-01-01`)) return 0
  // Sold on average half way through its year.
  const days = (at - startOfDate(`${year}-07-01`)) / DAY_MS
  return Math.round((days * DEFAULT_DAILY[kind]) / 1000) * 1000
}

/**
 * Where a vehicle started in Kete. Nobody has a three year old car at zero, so a
 * zero there means the odometer was left out, and its age says more.
 */
function startOf(vehicle: VehicleOdo): Reading & { known: boolean } {
  const guess = vehicle.start_km === 0 ? kmForAge(vehicle.kind, vehicle.year, vehicle.start_at) : 0
  return { at: vehicle.start_at, km: vehicle.start_km || guess, known: vehicle.start_km !== 0 }
}

/** Whether anybody has read the odometer, or all there is to go by is the vehicle's age. */
export const odometerRead = (vehicle: VehicleOdo, readings: readonly Reading[]): boolean =>
  vehicle.start_km > 0 || readings.some((r) => r.at !== vehicle.start_at)

/**
 * The readings that can all be true at once, oldest first.
 *
 * One mistyped reading (583,630 for 58,363) would otherwise bend every estimate
 * after it. An odometer only goes up, so this keeps the longest run of readings
 * that does, at a speed a car can manage, and leaves the odd one out.
 */
export function trustedReadings(vehicle: VehicleOdo, entries: readonly EntryOdo[]): Reading[] {
  const start = startOf(vehicle)
  const all: Reading[] = []
  for (const entry of entries) {
    if (entry.odo_km !== null && entry.odo_source !== 'guess') {
      all.push({ at: entry.at, km: entry.odo_km })
    }
  }
  // A guessed start only stands until there is one real reading.
  if (start.known || all.length === 0) all.push({ at: start.at, km: start.km })
  all.sort((a, b) => a.at - b.at || a.km - b.km)
  const best: number[] = []
  const previous: number[] = []
  let end = 0
  for (let i = 0; i < all.length; i += 1) {
    best[i] = 1
    previous[i] = -1
    const current = all[i] as Reading
    // Readings are few hundred at most and the plausible predecessor is nearly
    // always one of the last few, so looking back a bounded way is enough.
    for (let j = i - 1; j >= 0 && j >= i - 60; j -= 1) {
      const before = all[j] as Reading
      const days = Math.max(1, (current.at - before.at) / DAY_MS)
      const climbs = current.km >= before.km && current.km - before.km <= days * MAX_KM_A_DAY
      if (climbs && (best[j] as number) + 1 > (best[i] as number)) {
        best[i] = (best[j] as number) + 1
        previous[i] = j
      }
    }
    // A tie goes to the later chain: the newest reading is the one to believe.
    if ((best[i] as number) >= (best[end] as number)) end = i
  }
  const chain: Reading[] = []
  for (let i = end; i !== -1; i = previous[i] as number) chain.unshift(all[i] as Reading)
  return chain
}

/** Kilometres a day lately, from the readings when there are enough of them. */
export function dailyKm(
  vehicle: VehicleOdo,
  readings: readonly Reading[],
  now: number,
): { km: number; known: boolean } {
  const last = readings.at(-1)
  if (last) {
    const since = Math.min(last.at, now) - HABIT_MS
    const recent = readings.filter((r) => r.at >= since)
    // One reading before the window anchors it, so a driver who fills up every
    // three weeks still has a span to measure.
    const anchor = readings.findLast((r) => r.at < since)
    const span = recent.length >= 2 ? recent : anchor ? [anchor, ...recent] : recent
    const first = span[0]
    if (first && last.at - first.at >= 5 * DAY_MS && last.km > first.km) {
      return { km: (last.km - first.km) / ((last.at - first.at) / DAY_MS), known: true }
    }
  }
  if (vehicle.daily_km) return { km: vehicle.daily_km, known: false }
  return { km: DEFAULT_DAILY[vehicle.kind], known: false }
}

export interface OdometerEstimate {
  km: number
  /** True for a reading taken at that moment, false for something worked out. */
  exact: boolean
}

/** Where the odometer was, or is, at any moment. */
export function odometerAt(
  vehicle: VehicleOdo,
  readings: readonly Reading[],
  at: number,
  daily = dailyKm(vehicle, readings, at).km,
): OdometerEstimate {
  const first = readings[0] ?? startOf(vehicle)
  // Nobody has read it yet: what there is came from the vehicle's age.
  const guessed = vehicle.start_km === 0 && readings.length <= 1 && first.at === vehicle.start_at
  if (at <= first.at) {
    const back = Math.round(first.km - ((first.at - at) / DAY_MS) * daily)
    return { km: Math.max(0, back), exact: at === first.at && !guessed }
  }
  for (let i = 1; i < readings.length; i += 1) {
    const before = readings[i - 1] as Reading
    const after = readings[i] as Reading
    if (at === after.at) return { km: after.km, exact: true }
    if (at < after.at) {
      const share = (at - before.at) / (after.at - before.at)
      return { km: Math.round(before.km + share * (after.km - before.km)), exact: false }
    }
  }
  const last = readings.at(-1) ?? first
  // By whole days, so a reading taken this morning is still the reading tonight.
  const days = Math.floor((at - last.at) / DAY_MS)
  return { km: Math.round(last.km + days * daily), exact: days === 0 && !guessed }
}

/** Kilometres driven between two moments, for "sen a km" in any period. */
export function distanceBetween(
  vehicle: VehicleOdo,
  readings: readonly Reading[],
  from: number,
  to: number,
): number {
  if (to <= from) return 0
  // Receipts from before the vehicle was added take its history back with them.
  const start = Math.max(from, Math.min(vehicle.start_at, readings[0]?.at ?? vehicle.start_at))
  if (to <= start) return 0
  const daily = dailyKm(vehicle, readings, to).km
  return Math.max(
    0,
    odometerAt(vehicle, readings, to, daily).km - odometerAt(vehicle, readings, start, daily).km,
  )
}
