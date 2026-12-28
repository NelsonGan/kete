import type { Entry, Person } from './schema.ts'
import {
  type DateString,
  dateOf,
  daysBetween,
  daysInMonth,
  type MonthString,
  monthOf,
  shiftMonth,
} from './time.ts'

/**
 * BUDI95 and BUDI diesel quota.
 *
 * The limit belongs to a person, not a car, resets on the first of the month,
 * and has changed several times, so it is dated data from the server and never
 * a constant in the app. Everything here is an estimate from logged fills. The
 * official balance is on the government's own portal, and once somebody has
 * typed that in, it becomes the starting point.
 */
export interface QuotaStep {
  from: DateString
  litres: number
}

/** The ordinary monthly quota in force in a month. */
export function quotaLitres(steps: readonly QuotaStep[], month: MonthString): number {
  let litres = steps[0]?.litres ?? 0
  for (const step of [...steps].sort((a, b) => (a.from < b.from ? -1 : 1))) {
    if (step.from <= `${month}-31`) litres = step.litres
  }
  return litres
}

export interface QuotaFill {
  entryId: string
  date: DateString
  ml: number
}

export interface QuotaState {
  month: MonthString
  quotaMl: number
  usedMl: number
  leftMl: number
  resetsOn: DateString
  nextQuotaMl: number
  daysLeft: number
  fills: QuotaFill[]
  /** Litres by the end of the month at this pace. */
  paceMl: number
  /** The official figure this started from, if one was typed in this month. */
  checkedAt: number | null
  /**
   * Litres the portal says were used that no fill here accounts for. Below zero
   * when more was logged than the portal says.
   */
  unexplainedMl: number
}

type QuotaPerson = Pick<Person, 'id' | 'quota_ml' | 'balance_ml' | 'balance_at'>

const budiMl = (entry: Entry) => (entry.kind === 'fuel' ? entry.detail.budi_ml : 0)

export function quotaState(
  person: QuotaPerson,
  entries: readonly Entry[],
  steps: readonly QuotaStep[],
  now: number,
): QuotaState {
  const month = monthOf(now)
  let quotaMl = person.quota_ml ?? quotaLitres(steps, month) * 1000
  const fills: QuotaFill[] = entries
    .filter(
      (e) => e.at <= now && e.person_id === person.id && budiMl(e) > 0 && monthOf(e.at) === month,
    )
    .sort((a, b) => a.at - b.at)
    .map((e) => ({ entryId: e.id, date: dateOf(e.at), ml: budiMl(e) }))
  const loggedMl = fills.reduce((sum, f) => sum + f.ml, 0)

  const checked =
    person.balance_ml !== null &&
    person.balance_at !== null &&
    person.balance_at <= now &&
    monthOf(person.balance_at) === month
      ? { ml: person.balance_ml, at: person.balance_at }
      : null
  let usedMl = loggedMl
  let unexplainedMl = 0
  if (checked) {
    const before = entries.filter(
      (e) => e.person_id === person.id && monthOf(e.at) === month && e.at <= checked.at,
    )
    const loggedBefore = before.reduce((sum, e) => sum + budiMl(e), 0)
    // More left than the usual quota means this driver has a bigger one. What was
    // logged says nothing about it: a fill may have been on another MyKad.
    quotaMl = Math.max(quotaMl, checked.ml)
    unexplainedMl = quotaMl - checked.ml - loggedBefore
    usedMl = quotaMl - checked.ml + (loggedMl - loggedBefore)
  }

  const resetsOn = `${shiftMonth(month, 1)}-01`
  const today = dateOf(now)
  const dayOfMonth = +today.slice(8, 10)
  // Early in a month one fill says nothing about pace, so it counts as spread
  // over at least a week.
  const paceMl = Math.round((usedMl / Math.max(7, dayOfMonth)) * daysInMonth(month))
  return {
    month,
    quotaMl,
    usedMl,
    leftMl: Math.max(0, quotaMl - usedMl),
    resetsOn,
    nextQuotaMl: person.quota_ml ?? quotaLitres(steps, shiftMonth(month, 1)) * 1000,
    daysLeft: daysBetween(today, resetsOn),
    fills,
    paceMl: Math.max(usedMl, paceMl),
    checkedAt: checked?.at ?? null,
    unexplainedMl,
  }
}

/** Litres on each day, so two fills on one day read as what they add up to. */
export function litresByDay(fills: readonly QuotaFill[]): Map<DateString, number> {
  const days = new Map<DateString, number>()
  for (const fill of fills) days.set(fill.date, (days.get(fill.date) ?? 0) + fill.ml)
  return days
}

/** A difference this small is the pump's rounding, not a missing fill. */
export const QUOTA_TOLERANCE_ML = 1_500
