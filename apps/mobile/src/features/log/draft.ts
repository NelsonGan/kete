import {
  type CareItem,
  type ChargePlace,
  type DocumentType,
  dateOf,
  type EntryKind,
  type Grade,
  type ScanResult,
  type SpokenEntry,
  startOfDate,
} from '@kete/shared'

/**
 * What a photo, a sentence or a station page already knows about the entry about
 * to be made. Left here by whoever knows it and taken once by the form that opens.
 */
export interface Draft {
  kind?: EntryKind
  vehicle_id?: string
  at?: number
  amount_sen?: number | null
  litres_ml?: number | null
  grade?: Grade | null
  full?: boolean | null
  odometer_km?: number | null
  energy_wh?: number | null
  soc_from?: number | null
  soc_to?: number | null
  minutes?: number | null
  charge_place?: ChargePlace | null
  place?: {
    id: string | null
    name: string
    brand: string | null
    lat: number | null
    lon: number | null
  } | null
  items?: CareItem[]
  wash_type?: string | null
  /** It came from a sentence, typed or spoken. */
  said?: boolean
  /** The photo it was read from, still on the phone. */
  photo?: string | null
  until?: string | null
  cover_type?: 'road_tax' | 'insurance' | null
  /** A paper to keep in the glovebox, and not something that was done or paid. */
  paper?: DocumentType
}

let waiting: Draft | null = null

export function leaveDraft(draft: Draft): void {
  waiting = draft
}

export function takeDraft(): Draft {
  const draft = waiting ?? {}
  waiting = null
  return draft
}

/** The form each kind of entry is made in. */
export const FORM: Record<EntryKind, `/log/${string}`> = {
  fuel: '/log/fuel',
  charge: '/log/charge',
  care: '/log/care',
  wash: '/log/wash',
  toll: '/log/toll',
  parking: '/log/toll',
  cover: '/log/cover',
  other: '/log/other',
  odometer: '/log/odometer',
  work: '/log/work',
}

/** Where a draft is finished: the form for its kind, or the glovebox for a paper. */
export const formFor = (draft: Draft) =>
  draft.paper ? '/glovebox/new' : FORM[draft.kind ?? 'other']

const DAY = 86_400_000

/** A sentence becomes the start of a form. */
export function draftFromSpoken(said: SpokenEntry): Draft {
  return {
    kind: said.kind ?? 'other',
    said: true,
    at: Date.now() - said.days_ago * DAY,
    amount_sen: said.amount_sen,
    litres_ml: said.litres_ml,
    energy_wh: said.energy_wh,
    full: said.full,
    grade: said.grade,
    odometer_km: said.odometer_km,
    place: said.merchant
      ? {
          id: null,
          name: said.merchant,
          brand: said.merchant.toLowerCase().slice(0, 40),
          lat: null,
          lon: null,
        }
      : null,
    items: said.items.map((id) => ({ id })),
    wash_type: said.wash_type,
  }
}

/** A photo becomes the start of a form. The date on a receipt is when it happened. */
export function draftFromScan(read: ScanResult, photo: string): Draft {
  const insurance = read.document_type === 'insurance' || (!read.document_type && read.insurer)
  const renewal = insurance || read.document_type === 'road_tax'
  const paper = read.kind === 'document' && !renewal ? { paper: read.document_type ?? 'other' } : {}
  const kind: EntryKind =
    read.kind === 'pump'
      ? 'fuel'
      : read.kind === 'charger'
        ? 'charge'
        : read.kind === 'odometer'
          ? 'odometer'
          : read.kind === 'document'
            ? 'cover'
            : (read.entry_kind ?? 'other')
  const today = dateOf(Date.now())
  const past = read.date && read.date < today ? startOfDate(read.date) + 12 * 3_600_000 : Date.now()
  const labour = /upah|labou?r|service charge|sst|tax|cukai/i
  return {
    kind,
    at: past,
    amount_sen: read.amount_sen,
    litres_ml: read.litres_ml,
    grade: read.grade,
    odometer_km: read.odometer_km,
    energy_wh: read.energy_wh,
    soc_from: read.soc_from,
    soc_to: read.soc_to,
    minutes: read.minutes,
    charge_place: read.charge_place,
    place: read.merchant
      ? { id: null, name: read.merchant, brand: read.brand, lat: null, lon: null }
      : null,
    items: read.lines
      .filter((line) => line.item || !labour.test(line.name))
      .map((line) => ({
        id: line.item ?? 'other',
        name: line.name,
        ...(line.cost_sen === null ? {} : { cost_sen: line.cost_sen }),
      })),
    photo,
    until: read.until,
    cover_type: insurance ? 'insurance' : 'road_tax',
    ...paper,
  }
}
