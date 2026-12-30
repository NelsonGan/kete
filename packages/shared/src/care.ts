import {
  odometerAt,
  odometerRead,
  type Reading,
  trustedReadings,
  type VehicleOdo,
} from './odometer.ts'
import type { CatalogueEngine } from './reference.ts'
import type { Entry, EntryOf, Power, Reminder, Vehicle } from './schema.ts'
import {
  addDays,
  addMonths,
  type DateString,
  dateOf,
  dayNumber,
  daysBetween,
  startOfDate,
} from './time.ts'

/**
 * What needs doing, and when.
 *
 * A job falls due by distance or by date, whichever comes first. Distance is
 * turned into a date using how far this vehicle is driven a day, so everything
 * can be sorted on one line and said the way a person would: "in 17 days".
 */

type Care = EntryOf<'care'>
const isCare = (entry: Entry): entry is Care => entry.kind === 'care'

/** The bundled visit a workshop does: oil, filter, checks. Named by where it falls due. */
export const SERVICE = 'service'
/** Doing any of these counts as having had the service, and a service does them all. */
const SERVICE_ITEMS = ['engine_oil', 'oil_filter']

interface DoneAt {
  km: number | null
  on: DateString
  entryId: string | null
}

type Urgency = 'overdue' | 'soon' | 'later'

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
  /** The visit on the maker's schedule, such as 60000, for its price. Only for a car's `service`. */
  milestoneKm: number | null
  /** What to call it: where it falls due, as a round number. Null when `milestoneKm` is. */
  serviceKm: number | null
}

export interface CareContext {
  readings?: readonly Reading[]
  kmNow: number
  dailyKm: number
  today: DateString
  /** Where the odometer was when an entry without a reading was made. */
  odometerAtEntry: (entry: Entry) => number
}

const roundTo = (value: number, step: number) => Math.round(value / step) * step

/** A new car's first check is at 1,000 km, and some are brought in late for it. */
const FIRST_CHECK_KM = 2_000

/** A service by its round number. The one at 37,500 is not a 38,000 km service. */
const serviceName = (km: number) => roundTo(km, 500)

/**
 * Which visit on the maker's list a service was, for its price. One before the first full
 * service is a check of its own, such as the one at 1,000 km. 0 when it is too early to say.
 */
export const visitKm = (km: number, every: number): number =>
  roundTo(km, every) || roundTo(km, 1_000)

/**
 * What to call a service that was done: where the odometer was, as it says on the bill
 * and as its reminder was named. `service_km` is the visit on the maker's list, which
 * stands in when nobody read the odometer. Null for work that was not a service.
 */
export function servicedKm({
  odo_km,
  odo_source,
  detail,
}: Pick<Care, 'odo_km' | 'odo_source' | 'detail'>): number | null {
  if (!detail.service_km) return null
  if (odo_km === null || odo_source === 'guess') return detail.service_km
  return serviceName(odo_km) || detail.service_km
}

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
        : entry.detail.items.some(
            (i) =>
              i.id === reminder.item ||
              i.id === reminder.id ||
              (i.id === SERVICE && SERVICE_ITEMS.includes(reminder.item)),
          )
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
  if (typed) {
    const readings = context.readings ?? trustedReadings(vehicle, entries)
    // Remembered before anybody had read the odometer. Once somebody has, it says
    // about where that was, and the distance counts from there as well as the date.
    if (typed.km !== null || !odometerRead(vehicle, readings)) return typed
    const { km } = odometerAt(vehicle, readings, startOfDate(typed.on), context.dailyKm)
    return { ...typed, km }
  }
  // Never told: count from the day the vehicle was added, so the app asks in
  // good time instead of claiming something is overdue.
  const start =
    vehicle.start_km ||
    odometerAt(
      vehicle,
      context.readings ?? trustedReadings(vehicle, entries),
      vehicle.start_at,
      context.dailyKm,
    ).km
  // Workshops go by round numbers: a car that came at 38,200 had its 30,000 km
  // service, or is taken to, and 40,000 is next. Not 48,200.
  const round = reminder.item === SERVICE && vehicle.kind === 'car' && reminder.every_km
  const since = round ? Math.floor(start / round) * round : start
  return { km: reminder.last_km ?? since, on: dateOf(vehicle.start_at), entryId: null }
}

/**
 * A job remembered by its date alone, and where the odometer must have been about then.
 * With no odometer to count back from, the date is all there is: a guess kept here
 * would call the job overdue once the real reading came in.
 */
export function rememberedAs(
  on: DateString | null,
  { kmNow, dailyKm, today }: { kmNow: number | null; dailyKm: number; today: DateString },
): Pick<Reminder, 'last_on' | 'last_km'> {
  if (!on) return { last_on: null, last_km: null }
  const days = Math.max(0, daysBetween(on, today))
  return {
    last_on: on,
    last_km: kmNow === null ? null : Math.max(0, Math.round(kmNow - days * dailyKm)),
  }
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
  let serviceKm: number | null = null
  if (every && last.km !== null) {
    dueKm = last.km + every
    if (reminder.item === SERVICE && vehicle.kind === 'car' && every >= 1_000) {
      // Oil lasts a distance from when it was changed, so a service at 22,000 is due
      // again at 32,000, not 30,000. The check at 1,000 is extra: the makers still want
      // the car at 10,000. Their price lists go by round numbers throughout.
      if (last.km <= FIRST_CHECK_KM && last.km < every / 2) dueKm = every
      milestoneKm = Math.max(every, roundTo(last.km, every) + every)
      serviceKm = serviceName(dueKm)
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
    serviceKm,
  }
}

/** Everything being tracked for a vehicle, most pressing first. */
export function careList(
  reminders: readonly Reminder[],
  vehicle: VehicleOdo & Pick<Vehicle, 'id' | 'power' | 'body'>,
  entries: readonly Entry[],
  context: CareContext,
): CareStatus[] {
  return remindersOf(vehicle, reminders)
    .filter((r) => r.enabled && (r.every_km || r.every_months))
    .map((r) => careStatus(r, vehicle, entries, context))
    .sort((a, b) => a.daysLeft - b.daysLeft || b.progress - a.progress)
}

/** What a petrol engine needs and an electric motorcycle has none of. */
export const PETROL_ONLY = [
  'engine_oil',
  'oil_filter',
  'spark_plugs',
  'air_filter',
  'valves',
  'coolant',
  'gear_oil',
  'cvt_belt',
]

const EV_PARTS = ['ev_coolant', 'ev_gear_oil']
const HYBRID_HAS_NO = ['spark_plugs', 'transmission', 'timing_belt', ...EV_PARTS]
/** What `careJobs` says each kind of car has none of. packages/data tests that they agree. */
const NOT_ON_CAR: Record<Power, readonly string[]> = {
  petrol: ['hybrid_filter', ...EV_PARTS],
  hybrid: HYBRID_HAS_NO,
  phev: HYBRID_HAS_NO,
  diesel: ['spark_plugs', 'hybrid_filter', ...EV_PARTS],
  ev: [
    SERVICE,
    'engine_oil',
    'oil_filter',
    'air_filter',
    'spark_plugs',
    'coolant',
    'transmission',
    'timing_belt',
    'drive_belt',
    'fuel_filter',
    'hybrid_filter',
  ],
}

type Kind = Pick<Vehicle, 'id' | 'kind' | 'power' | 'body'>

/** Jobs there is no such part for on this vehicle. */
export function notOn({ kind, power, body }: Omit<Kind, 'id'>): Set<string> {
  if (kind === 'car') return new Set(NOT_ON_CAR[power])
  return new Set([
    ...(power === 'ev' ? PETROL_ONLY : []),
    ...(body === 'scooter' ? ['chain_lube', 'chain_set'] : ['cvt_belt', 'gear_oil']),
  ])
}

/**
 * A vehicle's reminders: one for each job, and none for a job it does not have.
 *
 * A vehicle can turn out to be another one. The reminders of the first are left where
 * they are and not shown, so nothing anybody in the garage said about them is lost, and
 * they are back if the change was the mistake. Two phones that each added the same
 * job settle on the older one.
 */
export function remindersOf(vehicle: Kind, reminders: readonly Reminder[]): Reminder[] {
  const wrong = notOn(vehicle)
  const one = new Map<string, Reminder>()
  for (const r of reminders) {
    if (r.vehicle_id !== vehicle.id) continue
    if (r.title !== null) one.set(r.id, r)
    else if (!wrong.has(r.item)) {
      const kept = one.get(r.item)
      if (!kept || r.id < kept.id) one.set(r.item, r)
    }
  }
  return [...one.values()]
}

/** Which jobs are watched from the first day. The rest are one switch away in Care. */
const WATCHED = {
  car: ['service', 'tyres', 'battery', 'brake_fluid', 'cabin_filter'],
  ev: ['tyre_rotation', 'tyres', 'cabin_filter', 'brake_fluid', 'battery'],
  chain: ['chain_lube', 'engine_oil', 'brake_pads_front', 'tyre_rear', 'battery'],
  scooter: ['engine_oil', 'gear_oil', 'cvt_belt', 'brake_pads_front', 'tyre_rear', 'battery'],
}

type Every = { km?: number | null; months?: number | null } | null | undefined
/** As much of a care job as this needs. `careJobs` in `@kete/data` is the list. */
type Job = { id: string; car?: Every; motorcycle?: Every }

/**
 * What a new vehicle is reminded of, and how often, so Care is useful before
 * anything has been logged. Intervals are the maker's where the catalogue has them.
 */
export function firstCare(
  vehicle: Pick<Vehicle, 'kind' | 'power' | 'body'>,
  spec: CatalogueEngine | null,
  jobs: readonly Job[],
): { item: string; every_km: number | null; every_months: number | null }[] {
  const bike = vehicle.kind === 'motorcycle'
  const electric = vehicle.power === 'ev'
  const set = bike
    ? vehicle.body === 'scooter' && spec?.drive !== 'chain'
      ? WATCHED.scooter
      : WATCHED.chain
    : electric
      ? WATCHED.ev
      : WATCHED.car
  return set
    .filter((item) => !(bike && electric && PETROL_ONLY.includes(item)))
    .map((item) => {
      if (item === SERVICE) {
        return { item, every_km: spec?.serviceKm ?? 10_000, every_months: spec?.serviceMonths ?? 6 }
      }
      if (item === 'engine_oil' && bike) {
        // Honda says 6,000 km. Workshops here say 3,000, which is the safer reminder.
        return { item, every_km: Math.min(spec?.oilKm ?? 3_000, 3_000), every_months: 6 }
      }
      const usual = jobs.find((job) => job.id === item)?.[bike ? 'motorcycle' : 'car']
      return { item, every_km: usual?.km ?? null, every_months: usual?.months ?? null }
    })
}

type Watched = ReturnType<typeof firstCare>[number]

/**
 * The reminders a vehicle is missing once it turns out to be another one. Those it has are
 * never written to: `remindersOf` hides what no longer applies, and an interval may
 * be one somebody else in the garage has just set on a phone with no signal.
 */
export function missingCare(
  reminders: readonly Reminder[],
  before: readonly Watched[],
  after: readonly Watched[],
): Watched[] {
  return after.filter(
    (w) =>
      !before.some((b) => b.item === w.item) &&
      !reminders.some((r) => r.title === null && r.item === w.item),
  )
}
