import { type CostGroup, groupOf, yearRange } from './costs.ts'
import { averageKmPerKwh, isCharge } from './energy.ts'
import { averageKmPerL, goodTanks, type Tank } from './fuel.ts'
import type { Entry, Vehicle } from './schema.ts'
import type { VehicleSummary } from './summary.ts'
import { monthOf, shiftMonth } from './time.ts'

/** Closer to the average than this is the weather and the traffic, not a change. */
const USUAL = 0.03

export type UseMark = 'better' | 'worse' | 'usual'

/** Tenths, rounded the way `toFixed(1)` writes them: 12.35 is shown as 12.3. */
const tenths = (value: number) => Math.round(Number(value.toFixed(1)) * 10)

/** One fill's figure against the average, for `+1.2` and the colour it is written in. */
export function againstAverage(value: number, average: number | null) {
  // Rounded as both are shown, so the difference is the one the driver can see.
  const by = average === null ? 0 : (tenths(value) - tenths(average)) / 10
  const mark: UseMark =
    average === null || by === 0 || Math.abs(value / average - 1) < USUAL
      ? 'usual'
      : by > 0
        ? 'better'
        : 'worse'
  return { by, mark }
}

/** How far one fill or charge went on what it used. */
export interface FillFigure {
  entryId: string
  at: number
  km: number
  /** Kilometres to a litre, or to a kilowatt-hour in an EV. More is better in both. */
  value: number
  by: number
  mark: UseMark
  /** The best of the year, picked out in the line of recent fills. */
  best: boolean
}

export interface FillUse {
  unit: 'km/L' | 'km/kWh'
  average: number | null
  senPerKm: number | null
  /** Oldest first, without the ones left out of the average. */
  figures: FillFigure[]
}

/**
 * What every fill in the logbook says about fuel use. A plug-in hybrid goes by its
 * petrol, because a kilometre there cannot be split between the two.
 */
export function fillUse(
  vehicle: Pick<Vehicle, 'power'>,
  entries: readonly Entry[],
  { tanks, legs }: Pick<VehicleSummary, 'tanks' | 'legs'>,
  year: number,
): FillUse {
  const ev = vehicle.power === 'ev'
  const good = goodTanks(tanks)
  const average = ev ? averageKmPerKwh(legs) : averageKmPerL(good)
  const found = ev
    ? legs.map((l) => ({ entryId: l.entryId, at: l.at, km: l.km, value: l.kmPerKwh }))
    : good.map((t) => ({ entryId: t.entryId, at: t.at, km: t.km, value: t.kmPerL }))

  const [from, to] = yearRange(year)
  const inYear = found.filter((f) => f.at >= from && f.at < to)
  // A record means nothing until there is something to have beaten.
  const best =
    inYear.length >= 3 ? inYear.reduce((a, b) => (b.value > a.value ? b : a)).entryId : null

  return {
    unit: ev ? 'km/kWh' : 'km/L',
    average,
    senPerKm: ev ? electricSenPerKm(entries, average) : tankSenPerKm(good, entries),
    figures: found.map((f) => {
      const against = againstAverage(f.value, average)
      // The best of a bad year is still nothing to point out.
      return { ...f, ...against, best: f.entryId === best && against.mark !== 'worse' }
    }),
  }
}

/** Petrol over full tanks, and in a plug-in hybrid what was paid to charge on the way. */
function tankSenPerKm(good: readonly Tank[], entries: readonly Entry[]): number | null {
  const km = good.reduce((sum, t) => sum + t.km, 0)
  if (km === 0) return null
  const charges = entries.filter(isCharge)
  const sen = good.reduce(
    (sum, t) =>
      charges.reduce((s, c) => (c.at > t.from && c.at <= t.at ? s + c.amount_sen : s), sum) +
      t.amountSen,
    0,
  )
  return sen / km
}

function electricSenPerKm(entries: readonly Entry[], kmPerKwh: number | null): number | null {
  const charges = entries.filter(isCharge)
  const wh = charges.reduce((sum, c) => sum + c.detail.energy_wh, 0)
  if (!kmPerKwh || wh === 0) return null
  return charges.reduce((sum, c) => sum + c.amount_sen, 0) / (wh / 1000) / kmPerKwh
}

/** What one kind of spending came to in each of the twelve months up to this one. */
export function yearOf(entries: readonly Entry[], group: CostGroup, now: number) {
  const current = monthOf(now)
  const months = Array.from({ length: 12 }, (_, i) => ({
    month: shiftMonth(current, i - 11),
    sen: 0,
  }))
  const byMonth = new Map(months.map((m) => [m.month, m]))
  let sen = 0
  let count = 0
  for (const entry of entries) {
    if (entry.at > now || entry.amount_sen === 0 || groupOf(entry.kind) !== group) continue
    const month = byMonth.get(monthOf(entry.at))
    if (!month) continue
    month.sen += entry.amount_sen
    sen += entry.amount_sen
    count += 1
  }
  return { sen, count, months }
}
