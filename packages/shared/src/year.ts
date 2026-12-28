import { costsBetween, yearRange } from './costs.ts'
import { bestTank, isFill, type Tank } from './fuel.ts'
import type { Entry } from './schema.ts'
import { dateOf } from './time.ts'

export interface YearReview {
  year: number
  km: number
  fills: number
  fuelSen: number
  litresMl: number
  washes: number
  totalSen: number
  best: Tank | null
  /** The place filled at most often. */
  usual: { name: string; count: number } | null
  busiestMonth: string | null
}

export function yearReview(
  year: number,
  entries: readonly Entry[],
  tanks: readonly Tank[],
  km: number,
): YearReview {
  const [from, to] = yearRange(year)
  const inYear = entries.filter((e) => e.at >= from && e.at < to)
  const fills = inYear.filter(isFill)
  const places = new Map<string, number>()
  for (const fill of fills) {
    if (fill.place_name) places.set(fill.place_name, (places.get(fill.place_name) ?? 0) + 1)
  }
  const usual = [...places.entries()].sort((a, b) => b[1] - a[1])[0]
  const months = new Map<string, number>()
  for (const entry of inYear) {
    const month = dateOf(entry.at).slice(0, 7)
    months.set(month, (months.get(month) ?? 0) + entry.amount_sen)
  }
  const costs = costsBetween(entries, from, to)
  return {
    year,
    km,
    fills: fills.length,
    fuelSen: costs.groups.find((g) => g.group === 'fuel')?.sen ?? 0,
    litresMl: fills.reduce((sum, f) => sum + f.detail.litres_ml, 0),
    washes: inYear.filter((e) => e.kind === 'wash').length,
    totalSen: costs.totalSen,
    best: bestTank(tanks.filter((t) => t.at >= from && t.at < to)),
    usual: usual ? { name: usual[0], count: usual[1] } : null,
    busiestMonth: [...months.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
  }
}
