import { careJobs } from '@kete/data'
import {
  type CatalogueEngine,
  type Entry,
  findSpec,
  firstCare,
  missingCare,
  newId,
  type Person,
  type Reminder,
  sameDriver,
  settleExpiry,
  type Vehicle,
} from '@kete/shared'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { track } from '@/lib/analytics'
import { haptic } from '@/lib/haptics'
import { useToast } from '@/ui'
import { useTablesNow, useWrite } from './garage'
import { loadCatalogue } from './summary'

/** The reminders a new vehicle starts with. */
const asReminder = (vehicle: Vehicle, first: ReturnType<typeof firstCare>[number]): Reminder => ({
  id: newId(),
  garage_id: vehicle.garage_id,
  vehicle_id: vehicle.id,
  ...first,
  title: null,
  last_km: null,
  last_on: null,
  enabled: true,
  snoozed_until: null,
})

/** How an entry came to be: typed, read off a photo, said, or one tap on an old one. */
type How = 'form' | 'photo' | 'said' | 'again'

export function useActions() {
  const write = useWrite()
  const tables = useTablesNow()
  const toast = useToast()
  const { t } = useTranslation()

  const addVehicle = useCallback(
    (vehicle: Vehicle, spec: CatalogueEngine | null) => {
      track('Vehicle Added', {
        kind: vehicle.kind,
        power: vehicle.power,
        from_list: spec !== null,
        nth: Object.keys(tables().vehicle).length + 1,
      })
      write(
        { table: 'vehicle', put: vehicle },
        ...firstCare(vehicle, spec, careJobs).map((first) => ({
          table: 'reminder' as const,
          put: asReminder(vehicle, first),
        })),
      )
    },
    [write, tables],
  )

  /** Saves a vehicle, and adds the reminders it lacks when it turned out to be another one. */
  const saveVehicle = useCallback(
    (was: Vehicle, next: Vehicle) => {
      const specs = [was, next].map((v) =>
        v.catalogue_id ? (findSpec(loadCatalogue(), v.catalogue_id)?.engine ?? null) : null,
      )
      const add = missingCare(
        Object.values(tables().reminder).filter((r) => r.vehicle_id === was.id),
        firstCare(was, specs[0] ?? null, careJobs),
        firstCare(next, specs[1] ?? null, careJobs),
      )
      write(
        { table: 'vehicle', put: next },
        ...add.map((w) => ({ table: 'reminder' as const, put: asReminder(next, w) })),
      )
    },
    [write, tables],
  )

  /** Saves an entry, and whatever else it settles: a new expiry date, a new odometer source. */
  const saveEntry = useCallback(
    (entry: Entry, also: Parameters<typeof write> = [], how: How = 'form') => {
      if (!(entry.id in tables().entry)) {
        track('Entry Logged', {
          kind: entry.kind,
          how,
          read_odometer: entry.odo_km !== null && entry.odo_source !== 'guess',
        })
      }
      write({ table: 'entry', put: entry }, ...also)
      haptic.done()
    },
    [write, tables],
  )

  const removeEntry = useCallback(
    (entry: Entry) => {
      const { vehicle, entry: entries, document } = tables()
      // A renewal typed wrong takes the expiry it gave the vehicle with it.
      const moved = settleExpiry(entry, null, {
        vehicles: Object.values(vehicle),
        entries: Object.values(entries),
        documents: Object.values(document),
      })
      const before = moved.flatMap((v) => vehicle[v.id] ?? [])
      const put = (row: Vehicle) => ({ table: 'vehicle' as const, put: row })
      write(
        { table: 'entry', del: { id: entry.id, garage_id: entry.garage_id } },
        ...moved.map(put),
      )
      toast({
        title: t('deleted'),
        icon: 'trash-fill',
        action: {
          title: t('undo'),
          onPress: () => write({ table: 'entry', put: entry, undo: true }, ...before.map(put)),
        },
      })
    },
    [write, tables, toast, t],
  )

  /**
   * What is true of a driver wherever they drive goes on their row in every garage. A new
   * name only goes where they had the old one: a family may call them something else.
   */
  const saveDriver = useCallback(
    (driver: Person, change: Partial<Pick<Person, 'name' | 'budi' | 'quota_ml'>>) => {
      const keys = Object.keys(change) as (keyof typeof change)[]
      const rows = Object.values(tables().person).filter((p) => sameDriver(p, driver))
      write(
        ...rows
          .map((p) => ({
            ...p,
            ...change,
            name: p.name === driver.name ? (change.name ?? p.name) : p.name,
          }))
          .filter((next, i) => keys.some((key) => next[key] !== rows[i]?.[key]))
          .map((put) => ({ table: 'person' as const, put })),
      )
    },
    [write, tables],
  )

  return { write, saveDriver, addVehicle, saveVehicle, saveEntry, removeEntry }
}

/** A blank entry for now, with nothing in it but whose it is. */
export function blankEntry(vehicle: Vehicle, person: Person | null, at = Date.now()) {
  return {
    id: newId(at),
    garage_id: vehicle.garage_id,
    vehicle_id: vehicle.id,
    at,
    odo_km: null,
    odo_source: null,
    amount_sen: 0,
    place_id: null,
    place_name: null,
    place_brand: null,
    lat: null,
    lon: null,
    person_id: person?.id ?? null,
    note: null,
    media: [],
  } satisfies Omit<Entry, 'kind' | 'detail'>
}
