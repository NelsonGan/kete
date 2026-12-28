/**
 * Calendar maths in Malaysian time.
 *
 * Malaysia is UTC+8 all year with no daylight saving, so a date is plain
 * arithmetic on the timestamp. That is on purpose instead of `Intl`: the phone,
 * the Workers and the tests must agree on which day a fill belongs to, whatever
 * time zone the phone is set to while its owner is abroad. BUDI95 resets on the
 * first of the month here, not wherever the phone happens to be.
 */

export const DAY_MS = 86_400_000
export const MYT_OFFSET_MS = 8 * 3_600_000

/** A calendar day in Malaysia, `YYYY-MM-DD`. */
export type DateString = string
/** A calendar month in Malaysia, `YYYY-MM`. */
export type MonthString = string

const pad = (n: number) => (n < 10 ? `0${n}` : String(n))

/** Days since 1970-01-01 of a calendar day. */
export function dayNumber(date: DateString): number {
  return Math.round(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / DAY_MS)
}

export function fromDayNumber(day: number): DateString {
  const d = new Date(day * DAY_MS)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

/** The Malaysian calendar day a moment falls on. */
export function dateOf(at: number): DateString {
  return fromDayNumber(Math.floor((at + MYT_OFFSET_MS) / DAY_MS))
}

export function monthOf(at: number): MonthString {
  return dateOf(at).slice(0, 7)
}

/** Midnight in Malaysia at the start of a day. */
export function startOfDate(date: DateString): number {
  return dayNumber(date) * DAY_MS - MYT_OFFSET_MS
}

/** Hours and minutes in Malaysia, for "9:41 am" and for off-peak electricity. */
export function clockOf(at: number): { hour: number; minute: number } {
  const ms = (((at + MYT_OFFSET_MS) % DAY_MS) + DAY_MS) % DAY_MS
  return { hour: Math.floor(ms / 3_600_000), minute: Math.floor((ms % 3_600_000) / 60_000) }
}

export function addDays(date: DateString, days: number): DateString {
  return fromDayNumber(dayNumber(date) + days)
}

export function daysInMonth(month: MonthString): number {
  return new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate()
}

/** 31 January plus one month is 28 February, not 3 March. */
export function addMonths(date: DateString, months: number): DateString {
  const index = +date.slice(0, 4) * 12 + (+date.slice(5, 7) - 1) + months
  const month = `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`
  return `${month}-${pad(Math.min(+date.slice(8, 10), daysInMonth(month)))}`
}

export function shiftMonth(month: MonthString, by: number): MonthString {
  return addMonths(`${month}-01`, by).slice(0, 7)
}

/** Whole days from one calendar day to another. Negative when `to` is earlier. */
export function daysBetween(from: DateString, to: DateString): number {
  return dayNumber(to) - dayNumber(from)
}

/** 0 is Monday, 6 is Sunday, which is how the calendars here are drawn. */
export function weekdayOf(date: DateString): number {
  return (((dayNumber(date) + 3) % 7) + 7) % 7
}

/** Months from one calendar month to another. */
export function monthsBetween(from: MonthString, to: MonthString): number {
  return (+to.slice(0, 4) - +from.slice(0, 4)) * 12 + (+to.slice(5, 7) - +from.slice(5, 7))
}

/** The weeks a month's calendar shows, Monday first, padded with its neighbours. */
export function monthGrid(month: MonthString): { date: DateString; inMonth: boolean }[] {
  const first = `${month}-01`
  const start = dayNumber(first) - weekdayOf(first)
  const cells = weekdayOf(first) + daysInMonth(month)
  const rows = Math.ceil(cells / 7)
  return Array.from({ length: rows * 7 }, (_, i) => {
    const date = fromDayNumber(start + i)
    return { date, inMonth: date.startsWith(month) }
  })
}

const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

export function isDateString(value: unknown): value is DateString {
  return typeof value === 'string' && DATE.test(value) && fromDayNumber(dayNumber(value)) === value
}
