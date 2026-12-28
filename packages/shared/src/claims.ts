import { monthRange } from './costs.ts'
import type { Entry, EntryOf, Vehicle } from './schema.ts'
import type { MonthString } from './time.ts'

export type WorkTrip = EntryOf<'work'>
export const isWork = (entry: Entry): entry is WorkTrip => entry.kind === 'work'

export interface ClaimMonth {
  month: MonthString
  /** Oldest first, the way a claim form lists them. */
  trips: WorkTrip[]
  km: number
  mileageSen: number
  /** Tolls and parking paid on the way, which are claimed at cost. */
  extrasSen: number
  totalSen: number
}

/**
 * What to claim for a month: distance at the employer's rate, and tolls and
 * parking as they were. A trip keeps the rate it was logged at, so a new rate
 * does not rewrite a claim already sent.
 */
export function claimMonth(entries: readonly Entry[], month: MonthString): ClaimMonth {
  const [from, to] = monthRange(month)
  const trips = entries
    .filter((e): e is WorkTrip => isWork(e) && e.at >= from && e.at < to)
    .sort((a, b) => a.at - b.at)
  const sum = (of: (trip: WorkTrip) => number) => trips.reduce((total, t) => total + of(t), 0)
  const mileageSen = sum((t) => tripClaim(t).mileageSen)
  const extrasSen = sum((t) => t.detail.extras_sen ?? 0)
  return {
    month,
    trips,
    km: sum((t) => t.detail.km),
    mileageSen,
    extrasSen,
    totalSen: mileageSen + extrasSen,
  }
}

export function tripClaim(trip: WorkTrip): { mileageSen: number; totalSen: number } {
  const mileageSen = Math.round(trip.detail.km * (trip.detail.rate_sen ?? 0))
  return { mileageSen, totalSen: mileageSen + (trip.detail.extras_sen ?? 0) }
}

/** The rate to start a new trip with: this vehicle's own, or the last one used. */
export const claimRate = (vehicle: Pick<Vehicle, 'claim_sen'>, entries: readonly Entry[]) =>
  vehicle.claim_sen ??
  entries.filter(isWork).reduce<WorkTrip | null>((a, b) => (!a || b.at > a.at ? b : a), null)
    ?.detail.rate_sen ??
  null
