import {
  type Entry,
  type EntryKind,
  type EntryOf,
  odometerAt,
  type Person,
  type PoiKind,
  type Vehicle,
  validateRow,
} from '@kete/shared'
import { useLocalSearchParams } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import {
  blankEntry,
  keepMedia,
  useActions,
  useCurrentVehicle,
  useDriver,
  useEntry,
  usePeople,
  useSummary,
  useVehicle,
  useVehicles,
} from '@/data'
import { reportError } from '@/lib/errors'
import { haptic } from '@/lib/haptics'
import { type Draft, takeDraft } from './draft'
import {
  type OdometerValue,
  type PlaceValue,
  placeFields,
  placeOf,
  useHere,
  useUsualPlaces,
} from './parts'

/** Which vehicle a form is for, what it is editing, and what is already known. */
export function useLogTarget(only?: (vehicle: Vehicle) => boolean) {
  const params = useLocalSearchParams<{ id?: string; vehicle?: string }>()
  const existing = useEntry(params.id)
  // Its own vehicle, even one since sold or changed to another power.
  const own = useVehicle(existing?.vehicle_id)
  const vehicles = useVehicles()
  const [current] = useCurrentVehicle()
  const [draft] = useState<Draft>(takeDraft)
  const suits = (v: Vehicle | null | undefined) => (v && (!only || only(v)) ? v : null)
  const [picked, setPicked] = useState<string | null>(
    existing?.vehicle_id ?? draft.vehicle_id ?? params.vehicle ?? null,
  )
  const asked = suits(vehicles.find((v) => v.id === picked))
  const vehicle = own
    ? picked === own.id
      ? own
      : (asked ?? own)
    : (asked ?? suits(current) ?? vehicles.find((v) => suits(v)) ?? null)
  return { vehicle, setVehicle: (v: Vehicle) => setPicked(v.id), existing, draft }
}

/**
 * The part of a form that is the same whatever is being logged: when, where, the
 * odometer, photos and whose it was. Every one starts at the best guess.
 */
export function useLogForm<K extends EntryKind>({
  vehicle,
  existing,
  draft,
  poi,
  kinds,
  assumeUsual = false,
}: {
  vehicle: Vehicle
  existing: EntryOf<K> | null
  draft: Draft
  poi: PoiKind | null
  kinds: readonly EntryKind[]
  /** Starts at the usual place when not standing in one. For a car wash, not for petrol. */
  assumeUsual?: boolean
}) {
  const { saveEntry } = useActions()
  const summary = useSummary(vehicle)
  const people = usePeople(vehicle.garage_id)
  const driver = useDriver(vehicle)
  const usual = useUsualPlaces(vehicle.id, kinds)
  const here = useHere(poi)

  const [at, setAt] = useState(existing?.at ?? draft.at ?? Date.now())
  const [place, setPlace] = useState<PlaceValue | null | undefined>(
    existing ? placeOf(existing as Entry) : (draft.place ?? undefined),
  )
  const [odo, setOdo] = useState<OdometerValue>(
    existing
      ? { km: existing.odo_km, source: existing.odo_source }
      : draft.odometer_km
        ? { km: draft.odometer_km, source: 'scan' }
        : { km: null, source: null },
  )
  const [media, setMedia] = useState<string[]>(existing?.media ?? [])
  const [personId, setPersonId] = useState<string | null | undefined>(
    existing ? existing.person_id : undefined,
  )

  // The photo a scan came from is worth keeping with what it turned into.
  useEffect(() => {
    if (!draft.photo) return
    keepMedia(draft.photo)
      .then((id) => setMedia((before) => [...before, id]))
      .catch((error) => reportError(error, { where: 'keep scan' }))
  }, [draft.photo])

  const recent = Math.abs(Date.now() - at) < 20 * 60_000
  const shownPlace =
    place !== undefined
      ? place
      : ((recent ? here : null) ?? (assumeUsual ? (usual[0] ?? null) : null))
  const person: Person | null =
    personId === undefined ? driver : (people.find((p) => p.id === personId) ?? null)
  const expected = useMemo(
    () => odometerAt(vehicle, summary.readings, at, summary.daily.km).km,
    [vehicle, summary, at],
  )

  /** The entry as it stands, with the part only this form knows added. */
  const build = (amount_sen: number, detail: EntryOf<K>['detail'], kind: K): Entry => {
    const base = existing ?? blankEntry(vehicle, person, at)
    const guess = odo.source === null || odo.source === 'guess'
    return {
      ...base,
      garage_id: vehicle.garage_id,
      vehicle_id: vehicle.id,
      kind,
      at,
      amount_sen,
      odo_km: guess ? expected : odo.km,
      odo_source: guess ? 'guess' : odo.source,
      ...placeFields(shownPlace),
      person_id: person?.id ?? null,
      media,
      detail,
    } as Entry
  }

  /** The field the server would refuse an entry for, or null when it would take it. */
  const refused = (entry: Entry): string | null => {
    const checked = validateRow('entry', entry)
    return checked.ok ? null : checked.field
  }
  /** Saves an entry the server will take. False, with nothing saved, when it would not. */
  const save = (entry: Entry, also: Parameters<typeof saveEntry>[1] = []): boolean => {
    if (refused(entry)) {
      haptic.warn()
      return false
    }
    saveEntry(entry, also, draft.photo ? 'photo' : draft.said ? 'said' : 'form')
    return true
  }

  return {
    summary,
    people,
    person,
    setPerson: (p: Person | null) => setPersonId(p?.id ?? null),
    at,
    setAt,
    place: shownPlace,
    setPlace,
    usual,
    here: recent ? here : null,
    odo,
    setOdo,
    expected,
    media,
    setMedia,
    build,
    refused,
    save,
  }
}
