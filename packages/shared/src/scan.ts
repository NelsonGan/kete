import { pumpAddsUp } from './checks.ts'
import type { ChargePlace, DocumentType, EntryKind, Grade } from './schema.ts'
import { isDateString } from './time.ts'

/**
 * What a photo turned out to be. One button takes any of them, so the driver
 * never has to say first what they are pointing at.
 */
export const SCAN_KINDS = ['pump', 'odometer', 'charger', 'receipt', 'document', 'unclear'] as const
export type ScanKind = (typeof SCAN_KINDS)[number]

export interface ScanLine {
  name: string
  item: string | null
  cost_sen: number | null
}

export interface ScanResult {
  kind: ScanKind
  amount_sen: number | null
  litres_ml: number | null
  price_sen: number | null
  grade: Grade | null
  odometer_km: number | null
  energy_wh: number | null
  soc_from: number | null
  soc_to: number | null
  minutes: number | null
  charge_place: ChargePlace | null
  /** For a receipt: which kind of entry it should become. */
  entry_kind: EntryKind | null
  merchant: string | null
  brand: string | null
  date: string | null
  lines: ScanLine[]
  document_type: DocumentType | null
  until: string | null
  plate: string | null
  insurer: string | null
  /** The three rows of the pump multiply out, so they were read right. */
  adds_up: boolean | null
}

export const EMPTY_SCAN: ScanResult = {
  kind: 'unclear',
  amount_sen: null,
  litres_ml: null,
  price_sen: null,
  grade: null,
  odometer_km: null,
  energy_wh: null,
  soc_from: null,
  soc_to: null,
  minutes: null,
  charge_place: null,
  entry_kind: null,
  merchant: null,
  brand: null,
  date: null,
  lines: [],
  document_type: null,
  until: null,
  plate: null,
  insurer: null,
  adds_up: null,
}

const num = (value: unknown): number | null => {
  let n = value
  if (typeof value === 'string') {
    // "RM 60.00" is a number. "unreadable" is not, and must never become 0.
    if (!/\d/.test(value)) return null
    n = Number(value.replace(/[^\d.-]/g, ''))
  }
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null
}
const scaled = (value: unknown, by: number, max: number): number | null => {
  const n = num(value)
  if (n === null) return null
  const out = Math.round(n * by)
  return out <= max ? out : null
}
const word = (value: unknown, max: number): string | null =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null
const among = <T extends string>(value: unknown, options: readonly T[]): T | null =>
  options.find((o) => o === value) ?? null

/**
 * Turns whatever the model answered into a result the app can trust.
 *
 * The model reports what it sees in ringgit, litres and kilometres. Everything
 * else happens here: units, ranges, and working out a third pump row from the
 * other two, so a glare-washed price does not lose a good read.
 */
export function normaliseScan(raw: unknown): ScanResult {
  if (typeof raw !== 'object' || raw === null) return { ...EMPTY_SCAN }
  const r = raw as Record<string, unknown>
  const kind = among(r.kind, SCAN_KINDS) ?? 'unclear'
  const result: ScanResult = {
    ...EMPTY_SCAN,
    kind,
    amount_sen: scaled(r.amount_rm, 100, 100_000_000),
    litres_ml: scaled(r.litres, 1000, 1_000_000),
    price_sen: scaled(r.price_per_litre_rm, 100, 10_000),
    grade: among(String(r.grade ?? ''), ['95', '97', 'diesel'] as const),
    odometer_km: scaled(r.odometer_km, 1, 2_000_000),
    energy_wh: scaled(r.energy_kwh, 1000, 1_000_000),
    soc_from: scaled(r.battery_from_percent, 1, 100),
    soc_to: scaled(r.battery_to_percent, 1, 100),
    minutes: scaled(r.minutes, 1, 100_000),
    charge_place: among(r.charge_type, ['home', 'ac', 'dc'] as const),
    entry_kind: among(r.entry_kind, [
      'fuel',
      'charge',
      'care',
      'wash',
      'toll',
      'parking',
      'cover',
      'other',
    ] as const),
    merchant: word(r.merchant, 120),
    brand: word(r.brand, 40)?.toLowerCase() ?? null,
    date: isDateString(r.date) ? r.date : null,
    document_type: among(r.document_type, [
      'grant',
      'licence',
      'insurance',
      'road_tax',
      'receipt',
      'warranty',
      'other',
    ] as const),
    until: isDateString(r.expiry_date) ? r.expiry_date : null,
    plate: word(r.plate, 14),
    insurer: word(r.insurer, 80),
    lines: Array.isArray(r.lines)
      ? r.lines.slice(0, 40).flatMap((line): ScanLine[] => {
          if (typeof line !== 'object' || line === null) return []
          const l = line as Record<string, unknown>
          const name = word(l.name, 80)
          if (!name) return []
          return [{ name, item: word(l.item, 40), cost_sen: scaled(l.cost_rm, 100, 100_000_000) }]
        })
      : [],
  }
  if (kind === 'pump' || (kind === 'receipt' && result.entry_kind === 'fuel')) completePump(result)
  return result
}

/** One misread digit makes nonsense of the third figure, and nonsense is left out. */
const within = (value: number, most: number): number | null => (value <= most ? value : null)

function completePump(result: ScanResult): void {
  const { amount_sen: amount, litres_ml: litres, price_sen: price } = result
  if (amount !== null && litres !== null && price !== null) {
    result.adds_up = pumpAddsUp(amount, litres, price)
  } else if (amount !== null && litres && price === null) {
    result.price_sen = within(Math.round(amount / (litres / 1000)), 10_000)
  } else if (amount !== null && price && litres === null) {
    result.litres_ml = within(Math.round((amount / price) * 100) * 10, 1_000_000)
  } else if (litres !== null && price !== null && amount === null) {
    result.amount_sen = within(Math.round((litres / 1000) * price), 100_000_000)
  }
}

/** A sentence turned into an entry: "full tank, RM60 at Shell Bangsar yesterday". */
export interface SpokenEntry {
  kind: EntryKind | null
  amount_sen: number | null
  litres_ml: number | null
  energy_wh: number | null
  full: boolean | null
  grade: Grade | null
  odometer_km: number | null
  merchant: string | null
  /** Days before today. */
  days_ago: number
  items: string[]
  wash_type: string | null
}
