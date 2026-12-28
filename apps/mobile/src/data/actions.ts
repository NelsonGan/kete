import { careJobs } from '@kete/data'
import {
  type CatalogueEngine,
  type Entry,
  newId,
  type Person,
  type Reminder,
  settleExpiry,
  type Vehicle,
} from '@kete/shared'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { track } from '@/lib/analytics'
import { haptic } from '@/lib/haptics'
import { useToast } from '@/ui'
import { useTablesNow, useWrite } from './garage'

/** Which jobs are watched from the first day. The rest are one switch away in Care. */
const WATCHED = {
  car: ['service', 'tyres', 'battery', 'brake_fluid', 'cabin_filter'],
  ev: ['tyre_rotation', 'tyres', 'cabin_filter', 'brake_fluid', 'battery'],
  chain: ['chain_lube', 'engine_oil', 'brake_pads_front', 'tyre_rear', 'battery'],
  scooter: ['engine_oil', 'gear_oil', 'cvt_belt', 'brake_pads_front', 'tyre_rear', 'battery'],
}

/**
 * The reminders a new vehicle starts with, so Care is useful before anything has
 * been logged. Intervals are the maker's where the catalogue has them.
 */
function firstReminders(vehicle: Vehicle, spec: CatalogueEngine | null): Reminder[] {
  const set =
    vehicle.kind === 'motorcycle'
      ? vehicle.body === 'scooter' && spec?.drive !== 'chain'
        ? WATCHED.scooter
        : WATCHED.chain
      : vehicle.power === 'ev'
        ? WATCHED.ev
        : WATCHED.car
  return set.map((item): Reminder => {
    const job = careJobs.find((j) => j.id === item)
    const usual = vehicle.kind === 'motorcycle' ? job?.motorcycle : job?.car
    const every =
      item === 'service'
        ? { km: spec?.serviceKm ?? 10_000, months: spec?.serviceMonths ?? 6 }
        : item === 'engine_oil' && vehicle.kind === 'motorcycle'
          ? // Honda says 6,000 km. Workshops here say 3,000, which is the safer reminder.
            { km: Math.min(spec?.oilKm ?? 3_000, 3_000), months: 6 }
          : { km: usual?.km ?? null, months: usual?.months ?? null }
    return {
      id: newId(),
      garage_id: vehicle.garage_id,
      vehicle_id: vehicle.id,
      item,
      title: null,
      every_km: every.km,
      every_months: every.months,
      last_km: null,
      last_on: null,
      enabled: true,
      snoozed_until: null,
    }
  })
}

/** How an entry came to be: typed, read off a photo, said, or one tap on an old one. */
export type How = 'form' | 'photo' | 'said' | 'again'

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
        ...firstReminders(vehicle, spec).map((put) => ({ table: 'reminder' as const, put })),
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
          onPress: () => write({ table: 'entry', put: entry }, ...before.map(put)),
        },
      })
    },
    [write, tables, toast, t],
  )

  return { write, addVehicle, saveEntry, removeEntry }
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
