import type { CareStatus } from './care.ts'
import { coverState } from './road-tax.ts'
import type { Vehicle } from './schema.ts'
import {
  addDays,
  clockOf,
  type DateString,
  dateOf,
  daysBetween,
  type MonthString,
  monthOf,
  shiftMonth,
  startOfDate,
} from './time.ts'

/**
 * What the phone will say, and when, worked out in advance so it needs no server.
 *
 * At most one a day and never at night. The most pressing thing takes the day,
 * and anything else waits for the next free one, so three jobs due together are
 * three quiet mornings and not three buzzes in a row.
 */
export type Nudge =
  | { kind: 'care'; vehicleId: string; reminderId: string; dueIn: number }
  | { kind: 'cover_renew'; vehicleId: string; what: 'insurance' | 'road_tax'; until: DateString }
  | { kind: 'cover_soon'; vehicleId: string; what: 'insurance' | 'road_tax'; dueIn: number }
  | { kind: 'quota'; personId: string; quotaMl: number }
  /** What the month came to, on the first of the next. Carries the new quota with it. */
  | { kind: 'recap'; month: MonthString; quotaMl: number | null }
  | { kind: 'odometer'; vehicleId: string }

export type Planned = Nudge & { at: number; date: DateString }

export interface ReminderChoices {
  care: boolean
  cover: boolean
  quota: boolean
  odometer: boolean
}

export interface ReminderInput {
  now: number
  vehicles: {
    vehicle: Pick<Vehicle, 'id' | 'insurance_until' | 'road_tax_until'>
    care: readonly CareStatus[]
    /** Days since the odometer was last read and not guessed. */
    readingAge: number
  }[]
  /** People whose quota ran low, for whom the first of the month is news. */
  quotas: { personId: string; quotaMl: number; resetsOn: DateString; low: boolean }[]
  /** Whether anything was logged this month, so there is a month to sum up. */
  spent: boolean
  choices: ReminderChoices
}

/** Ten in the morning: after the school run and before lunch. */
const HOUR = 10
/** iOS keeps 64 and drops the rest without a word. */
const MOST = 40
const HORIZON_DAYS = 400

type Wanted = { date: DateString; rank: number; nudge: (dueIn: number) => Nudge; due: DateString }

export function planReminders({ now, vehicles, quotas, spent, choices }: ReminderInput): Planned[] {
  const today = dateOf(now)
  const first = clockOf(now).hour < HOUR ? today : addDays(today, 1)
  const wanted: Wanted[] = []

  for (const { vehicle, care, readingAge } of vehicles) {
    if (choices.care) {
      for (const status of care) {
        const { reminder } = status
        const due = status.expectedOn
        const nudge = (dueIn: number): Nudge => ({
          kind: 'care',
          vehicleId: vehicle.id,
          reminderId: reminder.id,
          dueIn,
        })
        // Something due every few weeks is said once. A service is said a week
        // before as well, because a workshop wants booking.
        const long = (reminder.every_months ?? 0) >= 3 || (reminder.every_km ?? 0) >= 5_000
        const snooze = reminder.snoozed_until
        const early = addDays(due, -7)
        if (long && (!snooze || early >= snooze)) wanted.push({ date: early, rank: 2, nudge, due })
        // Keep the original due day for the overdue count when the snooze ends.
        const date = status.daysLeft < 0 ? first : due
        wanted.push({ date: snooze && snooze > date ? snooze : date, rank: 2, nudge, due })
      }
    }
    if (choices.cover) {
      for (const what of ['insurance', 'road_tax'] as const) {
        const until = what === 'insurance' ? vehicle.insurance_until : vehicle.road_tax_until
        if (!until) continue
        // Both on one day is one errand, and insurance has to come first.
        if (what === 'road_tax' && until === vehicle.insurance_until) continue
        const { renewFrom } = coverState(until, today)
        wanted.push({
          date: renewFrom,
          rank: 1,
          due: until,
          nudge: () => ({ kind: 'cover_renew', vehicleId: vehicle.id, what, until }),
        })
        for (const before of [14, 3, 0]) {
          wanted.push({
            date: addDays(until, -before),
            rank: 0,
            due: until,
            nudge: (dueIn) => ({ kind: 'cover_soon', vehicleId: vehicle.id, what, dueIn }),
          })
        }
      }
    }
    if (choices.odometer) {
      wanted.push({
        date: addDays(today, Math.max(1, 30 - readingAge)),
        rank: 4,
        due: today,
        nudge: () => ({ kind: 'odometer', vehicleId: vehicle.id }),
      })
    }
  }
  const low = quotas.find((q) => q.low)
  if (choices.quota && spent) {
    const month = monthOf(now)
    const date = `${shiftMonth(month, 1)}-01`
    // One morning, one message: the quota coming back is a line in the recap.
    wanted.push({
      date,
      rank: 1,
      due: date,
      nudge: () => ({ kind: 'recap', month, quotaMl: low?.quotaMl ?? null }),
    })
  } else if (choices.quota) {
    for (const { personId, quotaMl, resetsOn, low: ran } of quotas) {
      if (!ran) continue
      wanted.push({
        date: resetsOn,
        rank: 3,
        due: resetsOn,
        nudge: () => ({ kind: 'quota', personId, quotaMl }),
      })
    }
  }

  const taken = new Set<DateString>()
  const plan: Planned[] = []
  const ordered = wanted
    .filter((w) => w.date >= first && daysBetween(today, w.date) <= HORIZON_DAYS)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.rank - b.rank))
  for (const item of ordered) {
    let date = item.date
    while (taken.has(date)) date = addDays(date, 1)
    // Pushed back too far to still be about the day it was for.
    if (daysBetween(item.date, date) > 5) continue
    taken.add(date)
    plan.push({
      ...item.nudge(daysBetween(date, item.due)),
      date,
      at: startOfDate(date) + HOUR * 3_600_000,
    })
  }
  return plan.sort((a, b) => a.at - b.at).slice(0, MOST)
}
