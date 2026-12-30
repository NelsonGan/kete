import { careJobs } from '@kete/data'
import {
  type Catalogue,
  dateOf,
  type Entry,
  findSpec,
  type Gauge,
  gaugeOf,
  PETROL_ONLY,
  type Person,
  type QuotaState,
  quotaState,
  type Reminder,
  type ServicePrices,
  type Spec,
  summarise,
  type Vehicle,
  type VehicleSummary,
  wholeDriver,
} from '@kete/shared'
import { useEffect, useMemo, useState } from 'react'
import { AppState } from 'react-native'
import { useEntries, usePeople, useTable } from './garage'
import { useReference } from './queries'
import { useSession } from './session'

/** The time, moving on when the app comes back to the front and at midnight. */
export function useNow(): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const refresh = () => setNow(Date.now())
    const front = AppState.addEventListener('change', (state) => state === 'active' && refresh())
    const timer = setInterval(() => {
      setNow((before) => (dateOf(before) === dateOf(Date.now()) ? before : Date.now()))
    }, 60_000)
    return () => {
      front.remove()
      clearInterval(timer)
    }
  }, [])
  return now
}

/** The whole catalogue, read off the disk only when something needs it. */
export const loadCatalogue = (): Catalogue =>
  (require('@kete/data/catalogue') as { catalogue: Catalogue }).catalogue

/** What makers charge for each service, read off the disk only when something needs it. */
export const loadServicePrices = (): ServicePrices =>
  (require('@kete/data/service-prices') as { servicePrices: ServicePrices }).servicePrices

/** What the maker says about a vehicle that was picked from the catalogue. */
export const claimedFor = (vehicle: Vehicle): Spec | null =>
  vehicle.catalogue_id ? findSpec(loadCatalogue(), vehicle.catalogue_id) : null

const claims = new Map<string, { kmPerL?: number; rangeKm?: number }>()
export function claimed(vehicle: Vehicle) {
  const key = vehicle.catalogue_id
  if (!key) return undefined
  let found = claims.get(key)
  if (!found) {
    const engine = claimedFor(vehicle)?.engine
    found = { kmPerL: engine?.kmPerL, rangeKm: engine?.range }
    claims.set(key, found)
  }
  return found
}

interface Cached {
  vehicle: Vehicle
  entries: readonly Entry[]
  reminders: Record<string, Reminder>
  day: string
  summary: VehicleSummary
}
// Kept outside React: the dash, the logbook and the garage ask for the same one.
const cache = new Map<string, Cached>()

export function useSummary(vehicle: Vehicle): VehicleSummary {
  const entries = useEntries(vehicle.id)
  const reminders = useTable('reminder')
  const now = useNow()
  return useMemo(() => {
    // `now` only says a new day began. A fill saved a minute ago has to count too.
    const at = Math.max(now, Date.now())
    const day = dateOf(at)
    const kept = cache.get(vehicle.id)
    if (
      kept &&
      kept.vehicle === vehicle &&
      kept.entries === entries &&
      kept.reminders === reminders &&
      kept.day === day
    ) {
      return kept.summary
    }
    const summary = summarise({
      vehicle,
      entries,
      reminders: Object.values(reminders),
      now: at,
      claimed: claimed(vehicle),
    })
    cache.set(vehicle.id, { vehicle, entries, reminders, day, summary })
    return summary
  }, [vehicle, entries, reminders, now])
}

/** Whose MyKad fills this vehicle: the driver it names, or the first with a quota. */
export const driverOf = (vehicle: Vehicle, people: readonly Person[]): Person | null =>
  people.find((p) => p.id === vehicle.person_id) ?? people.find((p) => p.budi) ?? null

export function useDriver(vehicle: Vehicle | null): Person | null {
  const people = usePeople(vehicle?.garage_id)
  return vehicle ? driverOf(vehicle, people) : null
}

/**
 * Whether whoever fills this vehicle pays the BUDI price. With no vehicle it is whoever is
 * signed in, and a yes until that is known, because most people have a quota.
 */
export function useHasBudi(vehicle: Vehicle | null): boolean {
  const driver = useDriver(vehicle)
  const people = usePeople()
  const { user } = useSession()
  if (vehicle) return driver?.budi ?? false
  return people.find((p) => p.user_id !== null && p.user_id === user?.id)?.budi ?? true
}

/** A person's quota this month, across every vehicle they have filled. */
export function useQuota(person: Person | null): QuotaState | null {
  const entries = useTable('entry')
  const people = useTable('person')
  const { reference } = useReference()
  const now = useNow()
  return useMemo(
    () =>
      person?.budi
        ? quotaState(
            wholeDriver(person, Object.values(people), Math.max(now, Date.now())),
            Object.values(entries),
            reference.budi95.quota,
            Math.max(now, Date.now()),
          )
        : null,
    [person, people, entries, reference, now],
  )
}

export function useGauge(vehicle: Vehicle): {
  gauge: Gauge
  summary: VehicleSummary
  quota: QuotaState | null
} {
  const summary = useSummary(vehicle)
  const quota = useQuota(useDriver(vehicle))
  return useMemo(
    () => ({ gauge: gaugeOf(vehicle, summary, quota), summary, quota }),
    [vehicle, summary, quota],
  )
}

/** The care jobs that make sense for a vehicle, in the order a workshop thinks of them. */
export function jobsFor(vehicle: Pick<Vehicle, 'kind' | 'power'> & { drive?: string | null }) {
  return careJobs.filter((job) => {
    if (vehicle.kind === 'motorcycle') {
      if (!job.motorcycle) return false
      if (vehicle.power === 'ev') {
        return !PETROL_ONLY.includes(job.id)
      }
      return true
    }
    return job.car?.powers.includes(vehicle.power) ?? false
  })
}
