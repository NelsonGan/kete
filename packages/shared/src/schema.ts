/**
 * Every row the phone and the server exchange, written once.
 *
 * The interfaces are the types both sides use. The specs beside them are what
 * the server validates a write against and builds its SQL from, so a column
 * cannot exist in one place and not the other: `Specs` fails to compile when a
 * field is missing from either.
 *
 * Money is whole sen, fuel is millilitres, electricity is watt-hours and the
 * odometer is whole kilometres, because fractions of a sen are where totals
 * stop adding up.
 */

import { type Custom, checkCustom } from './custom.ts'

export const VEHICLE_KINDS = ['car', 'motorcycle'] as const
export const POWERS = ['petrol', 'diesel', 'hybrid', 'phev', 'ev'] as const
export const BODIES = [
  'hatch',
  'sedan',
  'suv',
  'mpv',
  'pickup',
  'coupe',
  'van',
  'wagon',
  'crossover',
  'kapcai',
  'scooter',
  'naked',
  'sport',
  'adventure',
  'cruiser',
] as const
export const GRADES = ['95', '97', 'diesel'] as const
/** Paints to choose from. A vehicle keeps the colour itself, so any other works too. */
export const PAINTS = {
  white: '#F4F4F2',
  silver: '#C9CED6',
  graphite: '#5A616B',
  black: '#22262C',
  red: '#C8202A',
  blue: '#2459C4',
  orange: '#F0701F',
  yellow: '#FFC21A',
  green: '#1F7A4D',
  brown: '#7A5A42',
} as const
export const FACES = ['kuning', 'malam', 'laut', 'perak', 'merah', 'jalan'] as const
export const REGIONS = ['peninsular', 'sabah', 'sarawak', 'labuan', 'langkawi'] as const
export const CHARGE_PLACES = ['home', 'ac', 'dc'] as const
const ENTRY_KINDS = [
  'fuel',
  'charge',
  'care',
  'wash',
  'toll',
  'parking',
  'cover',
  'other',
  'odometer',
  'work',
] as const
const ODO_SOURCES = ['typed', 'scan', 'guess'] as const
export const WASH_TYPES = ['hand', 'snow', 'machine', 'jet', 'mobile', 'detailing', 'home'] as const
export const DOCUMENT_TYPES = [
  'grant',
  'licence',
  'insurance',
  'road_tax',
  'receipt',
  'warranty',
  'other',
] as const

export type VehicleKind = (typeof VEHICLE_KINDS)[number]
export type Power = (typeof POWERS)[number]
export type Body = (typeof BODIES)[number]
/** One drawing for each shape. Rarer shapes borrow the nearest one. */
export const SHAPES = {
  hatch: 'hatch',
  wagon: 'hatch',
  sedan: 'sedan',
  coupe: 'sedan',
  suv: 'suv',
  mpv: 'mpv',
  van: 'mpv',
  pickup: 'pickup',
  crossover: 'crossover',
  kapcai: 'kapcai',
  scooter: 'scooter',
  sport: 'sport',
  naked: 'sport',
  adventure: 'sport',
  cruiser: 'sport',
} as const satisfies Record<Body, Body>
export type Grade = (typeof GRADES)[number]
export type Paint = keyof typeof PAINTS
export type Face = (typeof FACES)[number]
export type Region = (typeof REGIONS)[number]
export type ChargePlace = (typeof CHARGE_PLACES)[number]
export type EntryKind = (typeof ENTRY_KINDS)[number]
export type OdoSource = (typeof ODO_SOURCES)[number]
export type WashType = (typeof WASH_TYPES)[number]
export type DocumentType = (typeof DOCUMENT_TYPES)[number]

/** What the server stamps on every synced row. The phone reads it and never sends it. */
interface Stamped {
  /** The garage's revision when the row last changed. Drives incremental sync. */
  rev: number
  updated_at: number
}

export interface Person {
  id: string
  garage_id: string
  /** The account this driver signs in with, or null for somebody without the app. */
  user_id: string | null
  name: string
  /** Has a MyKad and a licence, so fills can draw on a BUDI95 quota. */
  budi: boolean
  /** A quota other than the ordinary one, for e-hailing drivers. */
  quota_ml: number | null
  /** The official balance they last read off the portal, and when. */
  balance_ml: number | null
  balance_at: number | null
  sort: number
}

export interface Vehicle {
  id: string
  garage_id: string
  kind: VehicleKind
  power: Power
  plate: string
  /** The white JPJePlate with a green strip that EVs carry. */
  ev_plate: boolean
  name: string | null
  make: string | null
  model: string | null
  year: number | null
  catalogue_id: string | null
  body: Body
  cc: number | null
  motor_kw: number | null
  tank_ml: number | null
  battery_wh: number | null
  grade: Grade | null
  /** Which drawing it is, such as `perodua-myvi-3`. Null: the plain shape of its body. */
  look: string | null
  /** The colour itself, `#RRGGBB`. */
  paint: string
  /** What its owner changed on the drawing beyond the paint. Null: nothing. */
  custom: Custom | null
  face: Face
  region: Region
  /**
   * Which road tax table applies, when the owner has said. JPJ goes by the
   * registration, and some crossovers are registered as saloons.
   */
  saloon: boolean | null
  /** The reading when the vehicle was added, which the first estimates start from. */
  start_km: number
  start_at: number
  /** What the owner says they drive a day, until there are readings to work it out. */
  daily_km: number | null
  charges_at: ChargePlace | null
  road_tax_until: string | null
  insurance_until: string | null
  insurer: string | null
  ncd_percent: number | null
  /** What work pays for a kilometre in it, in sen. */
  claim_sen: number | null
  /** Who usually drives it, so a fill lands on the right MyKad. */
  person_id: string | null
  sort: number
  /** Sold or scrapped. Kept, because its history is worth something to a buyer. */
  archived_at: number | null
}

interface FuelDetail {
  litres_ml: number
  grade: Grade
  /** Litres that drew on a BUDI quota. All of them, some of them, or none. */
  budi_ml: number
  /** What a litre cost at the pump, and what it cost past the quota. */
  price_sen: number
  market_sen: number | null
  full: boolean
  /** A fill before this one was never logged, so the distance is not this fuel's. */
  missed_before?: boolean
  /** Read off the gauge after a fill that was not to the top, in percent. */
  level_after?: number | null
  /** The figure Kete worked out from the other one. Neither, when both came from the pump. */
  worked_out?: 'amount' | 'litres' | null
}

interface ChargeDetail {
  energy_wh: number
  place: ChargePlace
  /** Sen per kWh. Tariffs have decimals. */
  price_sen: number | null
  soc_from: number | null
  soc_to: number | null
  minutes: number | null
  idle_sen?: number
}

export interface CareItem {
  id: string
  name?: string
  cost_sen?: number
  note?: string
}

interface CareDetail {
  items: CareItem[]
  by: 'workshop' | 'me'
  labour_sen?: number
  /** The scheduled service this was, such as 50000. */
  service_km?: number
}

interface WashDetail {
  type: WashType
  by: 'someone' | 'me'
  extras: string[]
  minutes?: number
}

interface TollDetail {
  from?: string
  to?: string
  highway?: string
}

interface ParkingDetail {
  minutes?: number
}

interface CoverDetail {
  type: 'road_tax' | 'insurance'
  until: string
  insurer?: string
  ncd_percent?: number
}

export interface OtherDetail {
  type: 'loan' | 'accessory' | 'fine' | 'other'
  label?: string
}

type OdometerDetail = Record<string, never>

/** A drive somebody else pays for. Not a cost: the petrol was already logged. */
interface WorkDetail {
  from?: string
  to?: string
  km: number
  /** Sen a kilometre at the time, or null while nobody has said. */
  rate_sen: number | null
  /** Tolls and parking on the way, claimed at cost. */
  extras_sen?: number
  purpose?: string
}

interface EntryDetails {
  fuel: FuelDetail
  charge: ChargeDetail
  care: CareDetail
  wash: WashDetail
  toll: TollDetail
  parking: ParkingDetail
  cover: CoverDetail
  other: OtherDetail
  odometer: OdometerDetail
  work: WorkDetail
}

interface EntryBase {
  id: string
  garage_id: string
  vehicle_id: string
  /** When it happened, which is not when it was logged. */
  at: number
  odo_km: number | null
  odo_source: OdoSource | null
  amount_sen: number
  place_id: string | null
  place_name: string | null
  place_brand: string | null
  lat: number | null
  lon: number | null
  /** Whose MyKad was used, or who paid. */
  person_id: string | null
  note: string | null
  /** Photos kept with it: a receipt, an invoice, the old oil filter. */
  media: string[]
}

export type EntryOf<K extends EntryKind> = EntryBase & { kind: K; detail: EntryDetails[K] }
export type Entry = { [K in EntryKind]: EntryOf<K> }[EntryKind]

export interface Reminder {
  id: string
  garage_id: string
  vehicle_id: string
  /** An item from the care catalogue, `service`, or `custom`. */
  item: string
  title: string | null
  every_km: number | null
  every_months: number | null
  /** When it was last done, for something done before the app was. */
  last_km: number | null
  last_on: string | null
  enabled: boolean
  snoozed_until: string | null
}

export interface Document {
  id: string
  garage_id: string
  vehicle_id: string | null
  person_id: string | null
  entry_id: string | null
  type: DocumentType
  title: string | null
  until: string | null
  media: string[]
  note: string | null
}

export interface TripPerson {
  name: string
  /** What they already paid towards it. */
  paid_sen: number
  settled: boolean
}

export interface Trip {
  id: string
  garage_id: string
  vehicle_id: string
  from_id: string
  to_id: string
  from_name: string
  to_name: string
  both_ways: boolean
  on_date: string
  km: number
  energy_sen: number
  toll_sen: number
  people: TripPerson[]
}

export interface Rows {
  person: Person
  vehicle: Vehicle
  entry: Entry
  reminder: Reminder
  document: Document
  trip: Trip
}

export type TableName = keyof Rows
/** Parents before children, so a batch applies in an order the foreign keys accept. */
export const TABLE_NAMES = [
  'person',
  'vehicle',
  'entry',
  'reminder',
  'document',
  'trip',
] as const satisfies readonly TableName[]

export type StampedRow<T extends TableName> = Rows[T] & Stamped

type FieldType =
  | { t: 'id' }
  | { t: 'text'; max: number; min?: number }
  | { t: 'int'; min: number; max: number }
  | { t: 'real'; min: number; max: number }
  | { t: 'bool' }
  | { t: 'date' }
  | { t: 'color' }
  | { t: 'enum'; values: readonly string[] }
  | { t: 'json'; check: (value: unknown, row: Record<string, unknown>) => unknown }

export type FieldSpec = FieldType & { opt?: true }
type Specs = { [T in TableName]: { [F in keyof Rows[T]]-?: FieldSpec } }

const id: FieldSpec = { t: 'id' }
const idOpt: FieldSpec = { t: 'id', opt: true }
const text = (max: number): FieldSpec => ({ t: 'text', max, min: 1 })
const textOpt = (max: number): FieldSpec => ({ t: 'text', max, opt: true })
const int = (min: number, max: number): FieldSpec => ({ t: 'int', min, max })
const intOpt = (min: number, max: number): FieldSpec => ({ t: 'int', min, max, opt: true })
const bool: FieldSpec = { t: 'bool' }
const boolOpt: FieldSpec = { t: 'bool', opt: true }
const dateOpt: FieldSpec = { t: 'date', opt: true }
const oneOf = (values: readonly string[]): FieldSpec => ({ t: 'enum', values })
const oneOfOpt = (values: readonly string[]): FieldSpec => ({ t: 'enum', values, opt: true })

/** 1 January 2000 to 2100. Wide enough for any real entry, narrow enough to catch seconds. */
const at = int(946_684_800_000, 4_102_444_800_000)
const atOpt = intOpt(946_684_800_000, 4_102_444_800_000)
export const MAX_SEN = 100_000_000
export const MAX_KM = 2_000_000
/** The longest a reminder can wait. */
export const MAX_MONTHS = 600
export const MAX_LITRES_ML = 1_000_000
export const MAX_ENERGY_WH = 1_000_000

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
const isNum = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max

function mediaList(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 12) throw new Error('media')
  for (const item of value) if (!ID_PATTERN.test(String(item))) throw new Error('media')
  return value as string[]
}

/**
 * Checks the part of a detail that calculations read. Keys it does not know are
 * kept: a newer app may send one that this server has not heard of yet, and
 * dropping it would lose what the driver typed.
 */
function entryDetail(value: unknown, row: Record<string, unknown>): unknown {
  if (!isRecord(value)) throw new Error('detail')
  const d = value
  const need = (ok: boolean, field: string) => {
    if (!ok) throw new Error(`detail.${field}`)
  }
  const optional = (field: string, ok: (v: unknown) => boolean) => {
    if (d[field] !== undefined && d[field] !== null) need(ok(d[field]), field)
  }
  switch (row.kind as EntryKind) {
    case 'fuel':
      need(isInt(d.litres_ml, 0, MAX_LITRES_ML), 'litres_ml')
      need((GRADES as readonly unknown[]).includes(d.grade), 'grade')
      need(isInt(d.budi_ml, 0, d.litres_ml as number), 'budi_ml')
      need(isNum(d.price_sen, 0, 10_000), 'price_sen')
      optional('market_sen', (v) => isNum(v, 0, 10_000))
      need(typeof d.full === 'boolean', 'full')
      optional('missed_before', (v) => typeof v === 'boolean')
      optional('level_after', (v) => isInt(v, 0, 100))
      optional('worked_out', (v) => v === 'amount' || v === 'litres')
      break
    case 'charge':
      need(isInt(d.energy_wh, 0, MAX_ENERGY_WH), 'energy_wh')
      need((CHARGE_PLACES as readonly unknown[]).includes(d.place), 'place')
      optional('price_sen', (v) => isNum(v, 0, 100_000))
      optional('soc_from', (v) => isInt(v, 0, 100))
      optional('soc_to', (v) => isInt(v, 0, 100))
      optional('minutes', (v) => isInt(v, 0, 100_000))
      optional('idle_sen', (v) => isInt(v, 0, MAX_SEN))
      break
    case 'care': {
      need(Array.isArray(d.items) && d.items.length <= 60, 'items')
      for (const item of d.items as unknown[]) {
        need(isRecord(item) && isText(item.id, 40) && item.id.length > 0, 'items.id')
        const i = item as Record<string, unknown>
        need(i.name === undefined || isText(i.name, 80), 'items.name')
        need(i.cost_sen === undefined || isInt(i.cost_sen, 0, MAX_SEN), 'items.cost_sen')
        need(i.note === undefined || isText(i.note, 200), 'items.note')
      }
      need(d.by === 'workshop' || d.by === 'me', 'by')
      optional('labour_sen', (v) => isInt(v, 0, MAX_SEN))
      optional('service_km', (v) => isInt(v, 0, MAX_KM))
      break
    }
    case 'wash':
      need((WASH_TYPES as readonly unknown[]).includes(d.type), 'type')
      need(d.by === 'someone' || d.by === 'me', 'by')
      need(
        Array.isArray(d.extras) && d.extras.length <= 20 && d.extras.every((e) => isText(e, 40)),
        'extras',
      )
      optional('minutes', (v) => isInt(v, 0, 10_000))
      break
    case 'toll':
      optional('from', (v) => isText(v, 80))
      optional('to', (v) => isText(v, 80))
      optional('highway', (v) => isText(v, 40))
      break
    case 'parking':
      optional('minutes', (v) => isInt(v, 0, 100_000))
      break
    case 'cover':
      need(d.type === 'road_tax' || d.type === 'insurance', 'type')
      need(typeof d.until === 'string' && DATE_PATTERN.test(d.until), 'until')
      optional('insurer', (v) => isText(v, 80))
      optional('ncd_percent', (v) => isNum(v, 0, 100))
      break
    case 'other':
      need(['loan', 'accessory', 'fine', 'other'].includes(d.type as string), 'type')
      optional('label', (v) => isText(v, 80))
      break
    case 'odometer':
      break
    case 'work':
      need(isInt(d.km, 0, 20_000), 'km')
      optional('rate_sen', (v) => isNum(v, 0, 10_000))
      optional('extras_sen', (v) => isInt(v, 0, MAX_SEN))
      optional('from', (v) => isText(v, 80))
      optional('to', (v) => isText(v, 80))
      optional('purpose', (v) => isText(v, 120))
      break
    default:
      throw new Error('kind')
  }
  return d
}

function tripPeople(value: unknown): unknown {
  if (!Array.isArray(value) || value.length > 30) throw new Error('people')
  for (const p of value) {
    if (!isRecord(p) || !isText(p.name, 60) || !isInt(p.paid_sen, 0, MAX_SEN)) {
      throw new Error('people')
    }
    if (typeof p.settled !== 'boolean') throw new Error('people')
  }
  return value
}

const ID_PATTERN = /^[0-9a-hjkmnp-tv-z]{22}$/
/** Better Auth mints its own user ids, which are not ours in shape. */
const FOREIGN_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/
const DATE_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

export const SPECS: Specs = {
  person: {
    id,
    garage_id: id,
    user_id: { t: 'text', max: 64, opt: true },
    name: text(60),
    budi: bool,
    quota_ml: intOpt(0, 5_000_000),
    balance_ml: intOpt(0, 5_000_000),
    balance_at: atOpt,
    sort: int(0, 1_000_000),
  },
  vehicle: {
    id,
    garage_id: id,
    kind: oneOf(VEHICLE_KINDS),
    power: oneOf(POWERS),
    plate: text(14),
    ev_plate: bool,
    name: textOpt(40),
    make: textOpt(40),
    model: textOpt(60),
    year: intOpt(1900, 2100),
    catalogue_id: textOpt(80),
    body: oneOf(BODIES),
    cc: intOpt(0, 20_000),
    motor_kw: { t: 'real', min: 0, max: 2_000, opt: true },
    tank_ml: intOpt(0, 1_000_000),
    battery_wh: intOpt(0, 1_000_000),
    grade: oneOfOpt(GRADES),
    look: textOpt(80),
    paint: { t: 'color' },
    custom: { t: 'json', check: checkCustom, opt: true },
    face: oneOf(FACES),
    region: oneOf(REGIONS),
    saloon: boolOpt,
    start_km: int(0, MAX_KM),
    start_at: at,
    daily_km: { t: 'real', min: 0, max: 2_000, opt: true },
    charges_at: oneOfOpt(CHARGE_PLACES),
    road_tax_until: dateOpt,
    insurance_until: dateOpt,
    insurer: textOpt(80),
    ncd_percent: { t: 'real', min: 0, max: 100, opt: true },
    claim_sen: { t: 'real', min: 0, max: 10_000, opt: true },
    person_id: idOpt,
    sort: int(0, 1_000_000),
    archived_at: atOpt,
  },
  entry: {
    id,
    garage_id: id,
    vehicle_id: id,
    kind: oneOf(ENTRY_KINDS),
    at,
    odo_km: intOpt(0, MAX_KM),
    odo_source: oneOfOpt(ODO_SOURCES),
    amount_sen: int(0, MAX_SEN),
    place_id: textOpt(40),
    place_name: textOpt(120),
    place_brand: textOpt(40),
    lat: { t: 'real', min: -90, max: 90, opt: true },
    lon: { t: 'real', min: -180, max: 180, opt: true },
    person_id: idOpt,
    note: textOpt(500),
    media: { t: 'json', check: mediaList },
    detail: { t: 'json', check: entryDetail },
  },
  reminder: {
    id,
    garage_id: id,
    vehicle_id: id,
    item: text(40),
    title: textOpt(80),
    every_km: intOpt(1, MAX_KM),
    every_months: intOpt(1, MAX_MONTHS),
    last_km: intOpt(0, MAX_KM),
    last_on: dateOpt,
    enabled: bool,
    snoozed_until: dateOpt,
  },
  document: {
    id,
    garage_id: id,
    vehicle_id: idOpt,
    person_id: idOpt,
    entry_id: idOpt,
    type: oneOf(DOCUMENT_TYPES),
    title: textOpt(80),
    until: dateOpt,
    media: { t: 'json', check: mediaList },
    note: textOpt(500),
  },
  trip: {
    id,
    garage_id: id,
    vehicle_id: id,
    from_id: text(40),
    to_id: text(40),
    from_name: text(80),
    to_name: text(80),
    both_ways: bool,
    on_date: { t: 'date' },
    km: int(0, 20_000),
    energy_sen: int(0, MAX_SEN),
    toll_sen: int(0, MAX_SEN),
    people: { t: 'json', check: tripPeople },
  },
}

type Validated<T extends TableName> = { ok: true; row: Rows[T] } | { ok: false; field: string }

const MAX_JSON_CHARS = 16_000

/**
 * A row as the server will store it, or the first field that is wrong.
 *
 * Unknown top-level fields are dropped (there is no column for them) and a
 * missing optional one defaults to null on insert. The API also checks which
 * fields were supplied before updating an existing row.
 */
export function validateRow<T extends TableName>(table: T, input: unknown): Validated<T> {
  if (!isRecord(input)) return { ok: false, field: 'row' }
  const out: Record<string, unknown> = {}
  for (const [field, spec] of Object.entries(SPECS[table]) as [string, FieldSpec][]) {
    const value = input[field]
    if (value === undefined || value === null) {
      if (!spec.opt) return { ok: false, field }
      out[field] = null
      continue
    }
    switch (spec.t) {
      case 'id':
        if (typeof value !== 'string' || !ID_PATTERN.test(value)) return { ok: false, field }
        out[field] = value
        break
      case 'text': {
        if (typeof value !== 'string') return { ok: false, field }
        const trimmed = value.trim()
        if (trimmed.length > spec.max) return { ok: false, field }
        if (trimmed.length === 0) {
          if (!spec.opt) return { ok: false, field }
          out[field] = null
          break
        }
        out[field] = trimmed
        break
      }
      case 'int':
        if (!isInt(value, spec.min, spec.max)) return { ok: false, field }
        out[field] = value
        break
      case 'real':
        if (!isNum(value, spec.min, spec.max)) return { ok: false, field }
        out[field] = value
        break
      case 'bool':
        if (typeof value !== 'boolean') return { ok: false, field }
        out[field] = value
        break
      case 'date':
        if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return { ok: false, field }
        out[field] = value
        break
      case 'color':
        if (typeof value !== 'string' || !/^#[0-9A-F]{6}$/.test(value)) return { ok: false, field }
        out[field] = value
        break
      case 'enum':
        if (typeof value !== 'string' || !spec.values.includes(value)) return { ok: false, field }
        out[field] = value
        break
      case 'json':
        try {
          const checked = spec.check(value, input)
          if (JSON.stringify(checked).length > MAX_JSON_CHARS) return { ok: false, field }
          out[field] = checked
        } catch (error) {
          return { ok: false, field: error instanceof Error ? error.message : field }
        }
        break
    }
  }
  if (table === 'person' && out.user_id !== null && !FOREIGN_ID_PATTERN.test(String(out.user_id))) {
    return { ok: false, field: 'user_id' }
  }
  return { ok: true, row: out as unknown as Rows[T] }
}

/** One change the phone made, in the order it made it. */
export type Mutation = {
  op: string
  table: TableName
  /** The row revision last seen by this phone, zero for a new row. */
  baseRev?: number
} & (
  | { put: Rows[TableName]; fields?: string[]; undo?: boolean; cancelDelete?: string }
  | { del: { id: string; garage_id: string } }
)

export type MutationResult =
  | {
      op: string
      ok: true
      rev: number
      /** False for an Undo of a live row, including on retry. */
      changed: boolean
      /** The merged row, only while it is still at this revision. */
      row?: Rows[TableName]
    }
  /** `code` says whether to try again, tell the driver, or offer Pro. */
  | { op: string; ok: false; code: MutationError; field?: string }

export type MutationError =
  'invalid' | 'not_member' | 'vehicle_limit' | 'missing_parent' | 'conflict'

export interface GarageSummary {
  id: string
  name: string
  owner_id: string
  role: 'owner' | 'member'
  /** True while its owner has Kete Pro, which covers everybody in it. */
  pro: boolean
  members: { user_id: string; name: string; role: 'owner' | 'member' }[]
}

export type SyncRows = { [T in TableName]: StampedRow<T>[] }

/**
 * A row that no longer exists. The server deletes for real and keeps only this,
 * so what a driver removes is gone. A deleted vehicle takes its entries with it
 * on both sides, and only the vehicle is listed.
 */
export interface Gone {
  table: TableName
  id: string
  garage_id: string
}

export interface SyncResponse {
  /** Opaque. Send it back next time to get only what changed since. */
  cursor: string
  /** Each garage's revision covered by this pull, including deletions. */
  through?: Record<string, number>
  garages: GarageSummary[]
  rows: Partial<SyncRows>
  gone: Gone[]
  /** Garages whose rows arrive complete: the phone replaces what it holds for them. */
  full: string[]
}
