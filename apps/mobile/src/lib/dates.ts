import {
  clockOf,
  type DateString,
  dateOf,
  daysBetween,
  type MonthString,
  weekdayOf,
} from '@kete/shared'
import { currentLanguage, type Language } from '@/i18n/language'

/**
 * Dates as Malaysians write them, in both languages.
 *
 * Written out by hand because Hermes ships no Malay date names, and a month that
 * reads "M12" is worse than none.
 */
const NAMES: Record<
  Language,
  { months: string[]; short: string[]; days: string[]; dayShort: string[]; letters: string[] }
> = {
  en: {
    months: [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ],
    short: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    dayShort: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    letters: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
  },
  ms: {
    months: [
      'Januari',
      'Februari',
      'Mac',
      'April',
      'Mei',
      'Jun',
      'Julai',
      'Ogos',
      'September',
      'Oktober',
      'November',
      'Disember',
    ],
    short: ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogos', 'Sep', 'Okt', 'Nov', 'Dis'],
    days: ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu', 'Ahad'],
    dayShort: ['Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab', 'Ahd'],
    letters: ['I', 'S', 'R', 'K', 'J', 'S', 'A'],
  },
}
const TODAY: Record<Language, [string, string, string]> = {
  en: ['Today', 'Yesterday', 'Tomorrow'],
  ms: ['Hari ini', 'Semalam', 'Esok'],
}

const names = () => NAMES[currentLanguage()]
const monthIndex = (value: string) => +value.slice(5, 7) - 1

export const today = (): DateString => dateOf(Date.now())

/** `December`. With a year when it is not this one. */
export function monthName(month: MonthString, now = today()): string {
  const name = names().months[monthIndex(month)] as string
  return month.slice(0, 4) === now.slice(0, 4) ? name : `${name} ${month.slice(0, 4)}`
}
/** `December 2025`, always with its year, for paper. */
export const monthYear = (month: MonthString): string =>
  `${names().months[monthIndex(month)]} ${month.slice(0, 4)}`
export const monthShort = (month: MonthString): string => names().short[monthIndex(month)] as string
export const monthLetter = (month: MonthString): string => monthShort(month).charAt(0)
export const dayLetters = (): string[] => names().letters
export const weekdayName = (date: DateString): string => names().days[weekdayOf(date)] as string
export const weekdayShort = (date: DateString): string =>
  names().dayShort[weekdayOf(date)] as string

/** `28 Dec`, with the year when somebody might otherwise wonder which. */
export function shortDate(date: DateString, now = today()): string {
  const base = `${+date.slice(8, 10)} ${monthShort(date.slice(0, 7))}`
  const clear = date.slice(0, 4) === now.slice(0, 4) || Math.abs(daysBetween(now, date)) < 180
  return clear ? base : `${base} ${date.slice(0, 4)}`
}

/** `28 December 2026`, for a paper or a receipt. */
export const longDate = (date: DateString): string =>
  `${+date.slice(8, 10)} ${names().months[monthIndex(date)]} ${date.slice(0, 4)}`

/** `Mon 28`, for a list already under its month. */
export const listDate = (date: DateString): string => `${weekdayShort(date)} ${+date.slice(8, 10)}`

/** The way somebody would say it: today, yesterday, Saturday, 28 Dec. */
export function sayDate(date: DateString, now = today()): string {
  const [same, before, after] = TODAY[currentLanguage()]
  const away = daysBetween(now, date)
  if (away === 0) return same
  if (away === -1) return before
  if (away === 1) return after
  if (away > -7 && away < 7) return weekdayName(date)
  return shortDate(date, now)
}

/** `9:41 am`, or `9:41 pagi`. */
export function sayClock(at: number): string {
  const { hour, minute } = clockOf(at)
  const twelve = hour % 12 || 12
  const clock = minute ? `${twelve}:${String(minute).padStart(2, '0')}` : String(twelve)
  if (currentLanguage() === 'en') return `${clock} ${hour < 12 ? 'am' : 'pm'}`
  const part = hour < 12 ? 'pagi' : hour < 14 ? 'tengah hari' : hour < 19 ? 'petang' : 'malam'
  return `${clock} ${part}`
}
