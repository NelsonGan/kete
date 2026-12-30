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

interface QuotaFill {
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

type QuotaPerson = Pick<Person, 'id' | 'quota_ml' | 'balance_ml' | 'balance_at'> & {
  /** Every row this driver has, when they are in more than one garage. */
  rows?: readonly string[]
}

/** Two rows for one driver: each garage somebody is in keeps its own. */
export const sameDriver = (a: Person, b: Person): boolean =>
  a.id === b.id || (a.user_id !== null && a.user_id === b.user_id)

/**
 * Everybody's rows, agreeing on who has a quota. A driver answers that in their own
 * garage, and a row made for them in another may still say something else.
 */
export function withOwnBudi(people: readonly Person[], garageId: string | null): Person[] {
  const own = people.filter((p) => p.garage_id === garageId && p.user_id !== null)
  return people.map((person) => {
    const answer = own.find((p) => sameDriver(p, person))
    return answer && answer.budi !== person.budi ? { ...person, budi: answer.budi } : person
  })
}

/** Each driver once, by the row in `garageId` where they have one there. */
export function eachDriver(people: readonly Person[], garageId: string | null): Person[] {
  const drivers: Person[] = []
  for (const person of people) {
    const at = drivers.findIndex((d) => sameDriver(d, person))
    if (at < 0) drivers.push(person)
    else if (person.garage_id === garageId) drivers[at] = person
  }
  return drivers
}

/**
 * A driver with all of their rows, because the quota belongs to the MyKad: what was
 * pumped into a car in one garage is gone from the other. It comes out the same from
 * whichever row it starts. The last balance typed in by `now` counts, and a limit
 * somebody chose counts over the ordinary one.
 */
export function wholeDriver(
  person: Person,
  people: readonly Person[],
  now: number,
): Person & { rows: string[] } {
  const all = [person, ...people.filter((p) => p.id !== person.id && sameDriver(p, person))]
  const limits = all.flatMap((p) => p.quota_ml ?? [])
  const checked = all
    .filter((p) => p.balance_at !== null && p.balance_at <= now)
    .sort((a, b) => (b.balance_at ?? 0) - (a.balance_at ?? 0))[0]
  return {
    ...person,
    quota_ml: limits.length ? Math.max(...limits) : null,
    balance_ml: checked?.balance_ml ?? null,
    balance_at: checked?.balance_at ?? null,
    rows: all.map((p) => p.id),
  }
}

const budiMl = (entry: Entry) => (entry.kind === 'fuel' ? entry.detail.budi_ml : 0)

export function quotaState(
  person: QuotaPerson,
  entries: readonly Entry[],
  steps: readonly QuotaStep[],
  now: number,
): QuotaState {
  const month = monthOf(now)
  const rows = person.rows ?? [person.id]
  const theirs = (e: Entry) => e.person_id !== null && rows.includes(e.person_id)
  let quotaMl = person.quota_ml ?? quotaLitres(steps, month) * 1000
  const fills: QuotaFill[] = entries
    .filter((e) => e.at <= now && theirs(e) && budiMl(e) > 0 && monthOf(e.at) === month)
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
    const before = entries.filter((e) => theirs(e) && monthOf(e.at) === month && e.at <= checked.at)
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
