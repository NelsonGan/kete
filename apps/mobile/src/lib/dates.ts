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
 * Dates as Malaysians write them, in all three languages.
 *
 * Written out by hand because Hermes ships no Malay or Chinese date names, and a month that
 * reads "M12" is worse than none.
 */
const ZH_MONTHS = Array.from({ length: 12 }, (_, i) => `${i + 1}月`)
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
  zh: {
    months: ZH_MONTHS,
    short: ZH_MONTHS,
    days: ['星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'],
    dayShort: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'],
    letters: ['一', '二', '三', '四', '五', '六', '日'],
  },
}
const TODAY: Record<Language, [string, string, string]> = {
  en: ['Today', 'Yesterday', 'Tomorrow'],
  ms: ['Hari ini', 'Semalam', 'Esok'],
  zh: ['今天', '昨天', '明天'],
}

/** Chinese says the year and the month before the day. */
const chinese = () => currentLanguage() === 'zh'
const names = () => NAMES[currentLanguage()]
const monthIndex = (value: string) => +value.slice(5, 7) - 1

export const today = (): DateString => dateOf(Date.now())

/** `December`. With a year when it is not this one. */
export function monthName(month: MonthString, now = today()): string {
  const name = names().months[monthIndex(month)] as string
  return month.slice(0, 4) === now.slice(0, 4) ? name : monthYear(month)
}
/** `December 2025`, always with its year, for paper. */
export const monthYear = (month: MonthString): string => {
  const [year, name] = [month.slice(0, 4), names().months[monthIndex(month)]]
  return chinese() ? `${year}年${name}` : `${name} ${year}`
}
const monthShort = (month: MonthString): string => names().short[monthIndex(month)] as string
/** The twelve months in short, for choosing one. */
export const monthNames = (): string[] => names().short
export const monthLetter = (month: MonthString): string =>
  chinese() ? `${monthIndex(month) + 1}` : monthShort(month).charAt(0)
export const dayLetters = (): string[] => names().letters
const weekdayName = (date: DateString): string => names().days[weekdayOf(date)] as string
export const weekdayShort = (date: DateString): string =>
  names().dayShort[weekdayOf(date)] as string

/** `28 Dec`, with the year when somebody might otherwise wonder which. */
export function shortDate(date: DateString, now = today()): string {
  const [day, month] = [+date.slice(8, 10), monthShort(date.slice(0, 7))]
  const clear = date.slice(0, 4) === now.slice(0, 4) || Math.abs(daysBetween(now, date)) < 180
  if (chinese()) return clear ? `${month}${day}日` : longDate(date)
  return clear ? `${day} ${month}` : `${day} ${month} ${date.slice(0, 4)}`
}

/** `28 December 2026`, for a paper or a receipt. */
export const longDate = (date: DateString): string =>
  chinese()
    ? `${monthYear(date.slice(0, 7))}${+date.slice(8, 10)}日`
    : `${+date.slice(8, 10)} ${names().months[monthIndex(date)]} ${date.slice(0, 4)}`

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

/** The same in the middle of a sentence: `tomorrow`, but still `Saturday`. */
export function sayDateInline(date: DateString, now = today()): string {
  const said = sayDate(date, now)
  return Math.abs(daysBetween(now, date)) <= 1 ? said.toLowerCase() : said
}

/** `9:41 am`, `9:41 pagi` or `早上 9:41`. */
export function sayClock(at: number): string {
  const { hour, minute } = clockOf(at)
  const twelve = hour % 12 || 12
  const clock = minute ? `${twelve}:${String(minute).padStart(2, '0')}` : String(twelve)
  if (chinese()) {
    const part =
      hour < 6 ? '凌晨' : hour < 12 ? '早上' : hour < 13 ? '中午' : hour < 19 ? '下午' : '晚上'
    return `${part} ${minute ? clock : `${clock} 点`}`
  }
  if (currentLanguage() === 'en') return `${clock} ${hour < 12 ? 'am' : 'pm'}`
  const part =
    hour < 1
      ? 'tengah malam'
      : hour < 12
        ? 'pagi'
        : hour < 14
          ? 'tengah hari'
          : hour < 19
            ? 'petang'
            : 'malam'
  return `${clock} ${part}`
}
