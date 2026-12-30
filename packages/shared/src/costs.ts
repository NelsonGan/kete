import type { Entry, EntryKind, Vehicle } from './schema.ts'
import { type DateString, dateOf, daysInMonth, type MonthString, startOfDate } from './time.ts'

/** The five places money goes, plus the rest. Colours and icons hang off these names. */
const COST_GROUPS = ['fuel', 'toll', 'care', 'cover', 'wash', 'other'] as const
export type CostGroup = (typeof COST_GROUPS)[number]

/** Charging is counted with fuel, but nobody with an EV buys fuel. */
export const costWord = (group: CostGroup, vehicle: Pick<Vehicle, 'power'>) =>
  group === 'fuel' && vehicle.power === 'ev' ? 'charge' : group

const GROUP: Record<EntryKind, CostGroup | null> = {
  fuel: 'fuel',
  charge: 'fuel',
  toll: 'toll',
  parking: 'toll',
  care: 'care',
  wash: 'wash',
  cover: 'cover',
  other: 'other',
  odometer: null,
  // Its petrol and tolls are entries of their own. Counting it would pay twice.
  work: null,
}

export const groupOf = (kind: EntryKind): CostGroup | null => GROUP[kind]

export interface CostSummary {
  totalSen: number
  groups: { group: CostGroup; sen: number; count: number }[]
}

/** What was spent from `from` up to, not including, `to`. Largest group first. */
export function costsBetween(entries: readonly Entry[], from: number, to: number): CostSummary {
  const groups = new Map<CostGroup, { sen: number; count: number }>()
  let totalSen = 0
  for (const entry of entries) {
    if (entry.at < from || entry.at >= to) continue
    const group = GROUP[entry.kind]
    if (!group || entry.amount_sen === 0) continue
    const sum = groups.get(group) ?? { sen: 0, count: 0 }
    sum.sen += entry.amount_sen
    sum.count += 1
    totalSen += entry.amount_sen
    groups.set(group, sum)
  }
  return {
    totalSen,
    groups: [...groups.entries()]
      .map(([group, sum]) => ({ group, ...sum }))
      .sort((a, b) => b.sen - a.sen || COST_GROUPS.indexOf(a.group) - COST_GROUPS.indexOf(b.group)),
  }
}

interface DaySpend {
  date: DateString
  sen: number
  /** The group that cost most that day, which is the colour its bar takes. */
  group: CostGroup | null
}

export function spendByDay(entries: readonly Entry[], month: MonthString): DaySpend[] {
  const days = Array.from({ length: daysInMonth(month) }, (_, i) => ({
    date: `${month}-${String(i + 1).padStart(2, '0')}`,
    sums: new Map<CostGroup, number>(),
  }))
  for (const entry of entries) {
    const date = dateOf(entry.at)
    const group = GROUP[entry.kind]
    if (!date.startsWith(month) || !group) continue
    const sums = days[+date.slice(8, 10) - 1]?.sums
    sums?.set(group, (sums.get(group) ?? 0) + entry.amount_sen)
  }
  return days.map(({ date, sums }) => {
    let sen = 0
    let top: CostGroup | null = null
    let most = 0
    for (const [group, sum] of sums) {
      sen += sum
      if (sum > most) {
        most = sum
        top = group
      }
    }
    return { date, sen, group: top }
  })
}

/**
 * Shares out a fixed number of ticks in proportion to the amounts, so the bar
 * always has the same number and every group that cost something shows at least
 * one. The remainder goes to whoever was rounded down the most.
 */
export function shareTicks(amounts: readonly number[], ticks: number): number[] {
  const total = amounts.reduce((sum, a) => sum + a, 0)
  if (total <= 0) return amounts.map(() => 0)
  const exact = amounts.map((a) => (a / total) * ticks)
  const out = exact.map((e, i) => ((amounts[i] as number) > 0 ? Math.max(1, Math.floor(e)) : 0))
  let left = ticks - out.reduce((sum, n) => sum + n, 0)
  const order = exact
    .map((e, i) => ({ i, rest: e - Math.floor(e) }))
    .filter(({ i }) => (amounts[i] as number) > 0)
    .sort((a, b) => b.rest - a.rest)
  for (let k = 0; left > 0 && order.length > 0; k += 1, left -= 1) {
    const slot = order[k % order.length] as { i: number }
    out[slot.i] = (out[slot.i] as number) + 1
  }
  // Too many single ticks for small groups: take them back from the largest.
  while (left < 0) {
    const largest = out.indexOf(Math.max(...out))
    out[largest] = (out[largest] as number) - 1
    left += 1
  }
  return out
}

/**
 * How many ticks are lit along the way from one job to the next. Something started
 * always shows one, and only something finished shows them all.
 */
export function progressTicks(value: number, total: number): number {
  if (value <= 0) return 0
  if (value >= 1) return total
  return Math.min(total - 1, Math.max(1, Math.round(value * total)))
}

export const monthRange = (month: MonthString): [number, number] => {
  const start = startOfDate(`${month}-01`)
  return [start, start + daysInMonth(month) * 86_400_000]
}

export const yearRange = (year: number): [number, number] => [
  startOfDate(`${year}-01-01`),
  startOfDate(`${year + 1}-01-01`),
]
