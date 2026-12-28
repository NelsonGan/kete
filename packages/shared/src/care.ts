import { startOf, type VehicleOdo } from './odometer.ts'
import type { Entry, EntryOf, Reminder, Vehicle } from './schema.ts'
import { addDays, addMonths, type DateString, dateOf, dayNumber, daysBetween } from './time.ts'

/**
 * What needs doing, and when.
 *
 * A job falls due by distance or by date, whichever comes first. Distance is
 * turned into a date using how far this vehicle is driven a day, so everything
 * can be sorted on one line and said the way a person would: "in 17 days".
 */

type Care = EntryOf<'care'>
export const isCare = (entry: Entry): entry is Care => entry.kind === 'care'

/** The bundled visit a workshop does: oil, filter, checks. Named by its milestone. */
export const SERVICE = 'service'
/** Doing any of these counts as having had the service. */
const SERVICE_ITEMS = ['engine_oil', 'oil_filter']

export interface DoneAt {
  km: number | null
  on: DateString
  entryId: string | null
}

export type Urgency = 'overdue' | 'soon' | 'later'

export interface CareStatus {
  reminder: Reminder
  last: DoneAt
  dueKm: number | null
  dueOn: DateString | null
  /** The day it is expected to fall due, by whichever comes first. */
  expectedOn: DateString
  daysLeft: number
  kmLeft: number | null
  /** 0 just done, 1 due now. Can pass 1. */
  progress: number
  urgency: Urgency
  /** The scheduled service coming up, such as 60000. Only for `service`. */
  milestoneKm: number | null
}

export interface CareContext {
  kmNow: number
  dailyKm: number
  today: DateString
  /** Where the odometer was when an entry without a reading was made. */
  odometerAtEntry: (entry: Entry) => number
}

const roundTo = (value: number, step: number) => Math.round(value / step) * step

function lastDone(
  reminder: Reminder,
  vehicle: VehicleOdo,
  entries: readonly Entry[],
  context: CareContext,
): DoneAt {
  let latest: Care | null = null
  for (const entry of entries) {
    if (!isCare(entry)) continue
    const matches =
      reminder.item === SERVICE
        ? entry.detail.service_km !== undefined ||
          entry.detail.items.some((i) => i.id === SERVICE || SERVICE_ITEMS.includes(i.id))
        : entry.detail.items.some((i) => i.id === reminder.item || i.id === reminder.id)
    if (matches && (!latest || entry.at > latest.at)) latest = entry
  }
  const typed: DoneAt | null = reminder.last_on
    ? { km: reminder.last_km, on: reminder.last_on, entryId: null }
    : null
  if (latest) {
    const on = dateOf(latest.at)
    if (!typed || on >= typed.on) {
      return { km: context.odometerAtEntry(latest), on, entryId: latest.id }
    }
  }
  if (typed) return typed
  // Never told: count from the day the vehicle was added, so the app asks in
  // good time instead of claiming something is overdue.
  const start = startOf(vehicle).km
  // Workshops go by round numbers: a car that came at 38,200 had its 30,000 km
  // service, or is taken to, and 40,000 is next. Not 48,200.
  const round = reminder.item === SERVICE && vehicle.kind === 'car' && reminder.every_km
  const since = round ? Math.floor(start / round) * round : start
  return { km: reminder.last_km ?? since, on: dateOf(vehicle.start_at), entryId: null }
}

export function careStatus(
  reminder: Reminder,
  vehicle: VehicleOdo,
  entries: readonly Entry[],
  context: CareContext,
): CareStatus {
  const last = lastDone(reminder, vehicle, entries, context)
  const every = reminder.every_km
  let dueKm: number | null = null
  let milestoneKm: number | null = null
  if (every && last.km !== null) {
    dueKm = last.km + every
    if (reminder.item === SERVICE && vehicle.kind === 'car' && every >= 1_000) {
      // Workshops name a service by its round number, and the 50,000 km one done
      // at 50,118 is still followed by the 60,000 km one, not one at 60,118.
      milestoneKm = Math.max(every, roundTo(last.km, every) + every)
      if (milestoneKm - last.km > every * 0.5) dueKm = milestoneKm
      else milestoneKm = roundTo(dueKm, every)
    }
  }
  const dueOn = reminder.every_months ? addMonths(last.on, reminder.every_months) : null

  const kmLeft = dueKm === null ? null : dueKm - context.kmNow
  const kmDays = kmLeft === null ? null : Math.ceil(kmLeft / Math.max(1, context.dailyKm))
  const dateDays = dueOn === null ? null : daysBetween(context.today, dueOn)
  const daysLeft = Math.min(
    kmDays ?? Number.POSITIVE_INFINITY,
    dateDays ?? Number.POSITIVE_INFINITY,
  )
  const finite = Number.isFinite(daysLeft) ? daysLeft : 3_650

  const kmProgress =
    dueKm !== null && last.km !== null && dueKm > last.km
      ? (context.kmNow - last.km) / (dueKm - last.km)
      : 0
  const dateProgress =
    dueOn !== null && dueOn > last.on
      ? daysBetween(last.on, context.today) / daysBetween(last.on, dueOn)
      : 0
  const progress = Math.max(0, kmProgress, dateProgress)

  // "Soon" is a fortnight for a car service, and proportionally less for a job
  // that comes round every few weeks, such as lubing a chain.
  const cycleDays = Math.max(
    1,
    Math.min(
      dueOn ? dayNumber(dueOn) - dayNumber(last.on) : Number.POSITIVE_INFINITY,
      every ? every / Math.max(1, context.dailyKm) : Number.POSITIVE_INFINITY,
    ),
  )
  const window = Math.min(21, Math.max(2, Math.round(cycleDays * 0.15)))
  const urgency: Urgency = finite <= 0 ? 'overdue' : finite <= window ? 'soon' : 'later'

  return {
    reminder,
    last,
    dueKm,
    dueOn,
    expectedOn: addDays(context.today, Math.max(-3_650, Math.min(3_650, finite))),
    daysLeft: finite,
    kmLeft,
    progress,
    urgency,
    milestoneKm,
  }
}

/** Everything being tracked for a vehicle, most pressing first. */
export function careList(
  reminders: readonly Reminder[],
  vehicle: VehicleOdo & Pick<Vehicle, 'id'>,
  entries: readonly Entry[],
  context: CareContext,
): CareStatus[] {
  return reminders
    .filter((r) => r.enabled && r.vehicle_id === vehicle.id && (r.every_km || r.every_months))
    .map((r) => careStatus(r, vehicle, entries, context))
    .sort((a, b) => a.daysLeft - b.daysLeft || b.progress - a.progress)
}
