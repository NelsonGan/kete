import type { CostGroup } from './costs.ts'
import { goodTanks, type Tank } from './fuel.ts'
import { type PriceWeek, pricesOn, quoteForLitres } from './prices.ts'
import type { Grade, Region } from './schema.ts'
import type { MonthSummary } from './summary.ts'
import { addDays, type DateString } from './time.ts'

/** What a price change means for one vehicle, small enough to keep for a check with the app closed. */
export interface FillContext {
  vehicleId: string
  grade: Grade
  region: Region
  /** What it would take to fill it now. */
  roomMl: number
  budiLeftMl: number
  // Absent in older contexts kept for the background price check.
  resetsOn?: DateString
  nextQuotaMl?: number
}

export interface FillAdvice {
  /** Tonight is dearer from midnight on. The other way round it is worth waiting. */
  when: 'tonight' | 'wait'
  /** The first day of the new price. */
  from: DateString
  /** Sen a litre, always positive. */
  bySen: number
  savesSen: number
  reset?: DateString
}

/** Under this nobody changes their evening. */
const WORTH_SEN = 50

/**
 * Whether to fill before a new price starts, for this tank and this quota.
 *
 * Within a BUDI quota the price does not move, so most weeks a RON95 driver is
 * told nothing, which is right.
 */
export function fillAdvice(
  weeks: readonly PriceWeek[],
  today: DateString,
  context: FillContext,
): FillAdvice | null {
  const now = pricesOn(weeks, today)
  const next = weeks
    .filter((w) => w.date > today && w.date <= addDays(today, 7))
    .sort((a, b) => (a.date < b.date ? -1 : 1))[0]
  if (!now || !next || context.roomMl <= 0) return null
  const reset =
    context.resetsOn &&
    context.nextQuotaMl !== undefined &&
    today < context.resetsOn &&
    next.date >= context.resetsOn &&
    context.grade !== '97'
  const cost = (week: PriceWeek, left = context.budiLeftMl) =>
    quoteForLitres(context.roomMl, {
      week,
      grade: context.grade,
      region: context.region,
      budiLeftMl: left,
    })
  const [before, after] = [cost(now), cost(next, reset ? context.nextQuotaMl : context.budiLeftMl)]
  const saves = after.amount_sen - before.amount_sen
  if (Math.abs(saves) < WORTH_SEN) return null
  const changedQuota = reset && after.budi_ml !== before.budi_ml
  const by = changedQuota
    ? Math.round((saves * 1000) / context.roomMl)
    : after.market_sen !== before.market_sen
      ? after.market_sen - before.market_sen
      : after.price_sen - before.price_sen
  return {
    ...(changedQuota ? { reset: context.resetsOn } : {}),
    when: saves > 0 ? 'tonight' : 'wait',
    from: next.date,
    bySen: Math.abs(by),
    savesSen: Math.abs(saves),
  }
}

/**
 * How much more fuel it is burning than it used to, as a share: 0.14 is 14%.
 *
 * Two tanks in a row, against at least four before them, because one tank of
 * city jams is not a fault. A soft tyre or a dragging brake shows up in both.
 */
export function thirstier(tanks: readonly Tank[]): number | null {
  const good = goodTanks(tanks)
  if (good.length < 6) return null
  const rate = (list: readonly Tank[]) =>
    list.reduce((sum, t) => sum + t.litresMl, 0) / list.reduce((sum, t) => sum + t.km, 0)
  const [last, before] = good.slice(-2) as [Tank, Tank]
  const usual = rate(good.slice(-10, -2))
  const both = rate([last, before])
  const each = Math.min(rate([last]), rate([before]))
  const more = both / usual - 1
  return more >= 0.1 && each / usual - 1 >= 0.05 ? more : null
}

/** The one group that moved most between two months, when one stands out. */
export function whatChanged(
  month: MonthSummary,
  before: MonthSummary,
): { group: CostGroup; bySen: number } | null {
  if (before.costs.totalSen === 0) return null
  const sums = new Map<CostGroup, number>()
  for (const g of month.costs.groups) sums.set(g.group, g.sen)
  for (const g of before.costs.groups) sums.set(g.group, (sums.get(g.group) ?? 0) - g.sen)
  const [top] = [...sums.entries()].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
  return top && Math.abs(top[1]) >= 1_000 ? { group: top[0], bySen: top[1] } : null
}
