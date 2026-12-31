import type { Entry, EntryKind, EntryOf, PriceWeek, Vehicle } from '../src/index.ts'
import { newId, startOfDate } from '../src/index.ts'

export const G = newId(1)
export const V = newId(2)
export const P = newId(3)

/** 9:41 am in Malaysia on a day. */
export const at = (date: string, hour = 9, minute = 41) =>
  startOfDate(date) + (hour * 60 + minute) * 60_000

export const myvi: Vehicle = {
  id: V,
  garage_id: G,
  kind: 'car',
  power: 'petrol',
  plate: 'VJY 4827',
  ev_plate: false,
  name: 'Myvi',
  make: 'Perodua',
  model: 'Myvi',
  year: 2023,
  catalogue_id: null,
  body: 'hatch',
  cc: 1496,
  motor_kw: null,
  tank_ml: 36_000,
  battery_wh: null,
  grade: '95',
  look: 'perodua-myvi-3',
  paint: '#F4F4F2',
  custom: null,
  face: 'kuning',
  region: 'peninsular',
  saloon: null,
  start_km: 50_000,
  start_at: at('2026-07-01'),
  daily_km: null,
  charges_at: null,
  road_tax_until: '2027-03-08',
  insurance_until: '2027-03-08',
  insurer: null,
  ncd_percent: 38.33,
  claim_sen: null,
  person_id: P,
  sort: 0,
  archived_at: null,
}

export function entry<K extends EntryKind>(
  kind: K,
  when: number,
  detail: EntryOf<K>['detail'],
  extra: Partial<Entry> = {},
): Entry {
  return {
    id: newId(when),
    garage_id: G,
    vehicle_id: V,
    kind,
    at: when,
    odo_km: null,
    odo_source: null,
    amount_sen: 0,
    place_id: null,
    place_name: null,
    place_brand: null,
    lat: null,
    lon: null,
    person_id: P,
    note: null,
    media: [],
    detail,
    ...extra,
  } as Entry
}

export const fill = (
  date: string,
  km: number | null,
  litres: number,
  extra: {
    full?: boolean
    missed?: boolean
    level?: number
    budi?: number
    sen?: number
    guess?: boolean
  } = {},
) =>
  entry(
    'fuel',
    at(date),
    {
      litres_ml: Math.round(litres * 1000),
      grade: '95',
      budi_ml: Math.round((extra.budi ?? litres) * 1000),
      price_sen: 199,
      market_sen: 337,
      full: extra.full ?? true,
      ...(extra.missed ? { missed_before: true } : {}),
      ...(extra.level === undefined ? {} : { level_after: extra.level }),
    },
    {
      odo_km: km,
      odo_source: km === null ? null : extra.guess ? 'guess' : 'typed',
      amount_sen: extra.sen ?? Math.round(litres * 199),
    },
  )

export const DEC: PriceWeek = {
  date: '2026-12-24',
  ron95: 337,
  ron95_budi: 199,
  ron97: 370,
  diesel: 422,
  diesel_budi: 210,
  diesel_east: 422,
}
