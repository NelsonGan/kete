import type { Entry, EntryOf } from './schema.ts'
import { type MonthString, monthOf } from './time.ts'

/**
 * Fuel use, full tank to full tank.
 *
 * The only honest way to measure it: between two times the tank was brimmed,
 * the litres pumped are the litres burnt. Partial fills in between just add up,
 * a full tank with no odometer reading carries on to the next one, and a fill
 * that was never logged is noticed rather than averaged in.
 */

export interface Tank {
  /** The full fill that closed it. */
  entryId: string
  from: number
  at: number
  fromKm: number
  toKm: number
  km: number
  litresMl: number
  amountSen: number
  kmPerL: number
  /** Every fill whose fuel was burnt over this distance. */
  fills: string[]
  /**
   * Too good to be true, which nearly always means a fill was never logged.
   * Left out of every average until the driver says otherwise.
   */
  suspect: 'missed_fill' | 'odometer' | null
}

type Fill = EntryOf<'fuel'>

export const isFill = (entry: Entry): entry is Fill => entry.kind === 'fuel'

const byTime = (a: Entry, b: Entry) => a.at - b.at || (a.odo_km ?? 0) - (b.odo_km ?? 0)

/** No petrol car does more than this, and no small motorcycle does more than that. */
const CEILING = { car: 38, motorcycle: 95 }

interface TankOptions {
  kind: 'car' | 'motorcycle'
  tankMl: number | null
}

export function tanksOf(entries: readonly Entry[], options: TankOptions): Tank[] {
  const fills = entries.filter(isFill).sort(byTime)
  const tanks: Tank[] = []
  let anchor: { at: number; km: number } | null = null
  let litres = 0
  let amount = 0
  let ids: string[] = []

  for (const fill of fills) {
    if (fill.detail.missed_before) anchor = null
    if (anchor) {
      litres += fill.detail.litres_ml
      amount += fill.amount_sen
      ids.push(fill.id)
    }
    const km = fill.odo_source === 'guess' ? null : fill.odo_km
    if (!fill.detail.full || km === null) continue
    if (anchor && km <= anchor.km) continue // a mistyped reading: wait for the next one
    if (anchor && litres > 0) {
      const distance = km - anchor.km
      tanks.push({
        entryId: fill.id,
        from: anchor.at,
        at: fill.at,
        fromKm: anchor.km,
        toKm: km,
        km: distance,
        litresMl: litres,
        amountSen: amount,
        kmPerL: distance / (litres / 1000),
        fills: ids,
        suspect: null,
      })
    }
    anchor = { at: fill.at, km }
    litres = 0
    amount = 0
    ids = []
  }
  return flagSuspects(tanks, options)
}

/** How full the tank was left, in percent: to the top, as the driver said, or not known. */
export const levelAfter = (fill: Fill): number | null =>
  fill.detail.full ? 100 : (fill.detail.level_after ?? null)

/**
 * A gauge is read to about an eighth. Over less than half a tank, being one mark out
 * would decide the figure, so a shorter stretch waits for the next fill.
 */
const ENOUGH = 0.5

/**
 * Fuel use for a driver who rarely fills up, from how full they said the tank was.
 *
 * What was burnt is what went in, and what the gauge fell by. It is only as good as a
 * glance at a gauge, so it is kept apart from the full tanks, and a fill that has a
 * measured figure gets no estimate. `short` names the fills that are waiting for more
 * to be burnt.
 */
export function estimatesOf(
  entries: readonly Entry[],
  { kind, tankMl }: TankOptions,
  measured: readonly Tank[],
): { estimates: Tank[]; short: string[] } {
  if (!tankMl) return { estimates: [], short: [] }
  const exact = new Set(measured.map((t) => t.entryId))
  const found: Tank[] = []
  const short: string[] = []
  let anchor: { at: number; km: number; level: number } | null = null
  let litres = 0
  let amount = 0
  let ids: string[] = []
  for (const fill of entries.filter(isFill).sort(byTime)) {
    if (fill.detail.missed_before) anchor = null
    if (anchor) {
      litres += fill.detail.litres_ml
      amount += fill.amount_sen
      ids.push(fill.id)
    }
    const km = fill.odo_source === 'guess' ? null : fill.odo_km
    const level = levelAfter(fill)
    if (level === null || km === null) continue
    if (anchor && km <= anchor.km) continue
    if (anchor && litres > 0 && !exact.has(fill.id)) {
      const burnt = litres + ((anchor.level - level) / 100) * tankMl
      if (burnt >= tankMl * ENOUGH) {
        found.push({
          entryId: fill.id,
          from: anchor.at,
          at: fill.at,
          fromKm: anchor.km,
          toKm: km,
          km: km - anchor.km,
          litresMl: Math.round(burnt),
          // Some of what was paid for may still be in the tank, or was there before.
          amountSen: Math.round((amount * burnt) / litres),
          kmPerL: (km - anchor.km) / (burnt / 1000),
          fills: ids,
          suspect: null,
        })
      } else if (!fill.detail.full) {
        short.push(fill.id)
        continue
      }
    }
    anchor = { at: fill.at, km, level }
    litres = 0
    amount = 0
    ids = []
  }
  const known = goodTanks(measured)
  const usual = known.length >= 3 ? known : found
  return { estimates: flagSuspects(found, { kind, tankMl: null }, usual), short }
}

/** What an average is worked out from: full tanks when there are any, or the estimates. */
export function basisOf(tanks: readonly Tank[], estimates: readonly Tank[]) {
  const measured = goodTanks(tanks)
  return measured.length
    ? { tanks: measured, estimated: false }
    : { tanks: goodTanks(estimates), estimated: true }
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2
    ? (sorted[middle] as number)
    : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2
}

/**
 * A tank is judged against this vehicle's own usual once there are three to go
 * by. Forgetting one fill of two makes the figure double, and even forgetting
 * one of three adds half again, while a long highway run rarely adds a third.
 */
function flagSuspects(
  tanks: Tank[],
  { kind, tankMl }: TankOptions,
  against: readonly Tank[] = tanks,
): Tank[] {
  const usual = against.length >= 3 ? median(against.map((t) => t.kmPerL)) : null
  return tanks.map((tank) => {
    const high = usual === null ? CEILING[kind] : Math.min(CEILING[kind], usual * 1.45)
    // More distance than a full tank could cover, on less than a full tank.
    const beyondTank =
      usual !== null &&
      tankMl !== null &&
      tank.litresMl <= tankMl &&
      tank.km > (tankMl / 1000) * usual * 1.3
    if (tank.kmPerL > high || beyondTank) return { ...tank, suspect: 'missed_fill' }
    if (usual !== null && tank.kmPerL < usual * 0.45) return { ...tank, suspect: 'odometer' }
    return tank
  })
}

export const goodTanks = (tanks: readonly Tank[]) => tanks.filter((t) => t.suspect === null)

/** Distance over fuel, not the mean of each tank's figure: a short tank counts for less. */
export function averageKmPerL(tanks: readonly Tank[]): number | null {
  const good = goodTanks(tanks)
  const litres = good.reduce((sum, t) => sum + t.litresMl, 0)
  if (litres === 0) return null
  return good.reduce((sum, t) => sum + t.km, 0) / (litres / 1000)
}

/** Fuel use lately: the last five good tanks, so a repair or a new route shows up. */
export function recentKmPerL(tanks: readonly Tank[]): number | null {
  return averageKmPerL(goodTanks(tanks).slice(-5))
}

interface MonthUse {
  month: MonthString
  kmPerL: number
  tanks: number
}

export function monthlyUse(tanks: readonly Tank[]): MonthUse[] {
  const months = new Map<MonthString, Tank[]>()
  for (const tank of goodTanks(tanks)) {
    const month = monthOf(tank.at)
    months.set(month, [...(months.get(month) ?? []), tank])
  }
  return [...months.entries()]
    .map(([month, list]) => ({
      month,
      kmPerL: averageKmPerL(list) as number,
      tanks: list.length,
    }))
    .sort((a, b) => (a.month < b.month ? -1 : 1))
}

export function bestTank(tanks: readonly Tank[]): Tank | null {
  return goodTanks(tanks).reduce<Tank | null>(
    (best, t) => (!best || t.kmPerL > best.kmPerL ? t : best),
    null,
  )
}

export interface TankLevel {
  leftMl: number
  /** Null until there is a fuel use figure to turn litres into distance. */
  rangeKm: number | null
  /** False when no level was ever known, so it is a guess from empty. */
  known: boolean
}

/**
 * What is left in the tank, from the last time it was full or the driver said how
 * full it was, everything added since and the distance driven since.
 */
export function tankLevel(
  entries: readonly Entry[],
  tankMl: number,
  kmNow: number,
  kmPerL: number,
  odometerAtEntry: (entry: Entry) => number,
): TankLevel | null {
  const fills = entries.filter(isFill).sort(byTime)
  const lastKnown = fills.findLastIndex((f) => levelAfter(f) !== null)
  const start = lastKnown === -1 ? 0 : lastKnown
  const first = fills[start]
  if (!first) return null
  const level = levelAfter(first)
  let left =
    level === null ? Math.min(tankMl, first.detail.litres_ml) : Math.round((level / 100) * tankMl)
  let km = odometerAtEntry(first)
  for (const fill of fills.slice(start + 1)) {
    const at = odometerAtEntry(fill)
    left = Math.max(0, left - (Math.max(0, at - km) / kmPerL) * 1000)
    left = Math.min(tankMl, left + fill.detail.litres_ml)
    km = at
  }
  left = Math.max(0, left - (Math.max(0, kmNow - km) / kmPerL) * 1000)
  return { leftMl: left, rangeKm: (left / 1000) * kmPerL, known: lastKnown !== -1 }
}
