import type { HomeTariff } from './electricity.ts'
import type { QuotaStep } from './quota.ts'
import type { RoadTaxTables } from './road-tax.ts'
import type { Body, Grade, Paint, Power, VehicleKind } from './schema.ts'

/**
 * Rates set by somebody else, that change without the app being updated.
 *
 * The app carries a copy so it works on its first launch with no signal, and
 * the server sends a newer one when there is one. `version` is a date.
 */
export interface Reference {
  version: string
  /** One quota for petrol and diesel together, per MyKad. */
  budi95: { quota: QuotaStep[]; eHailing: number[]; dieselPickup: number; maxFillSen: number }
  ncd: { car: number[]; motorcycle: number[] }
  roadTax: RoadTaxTables
  renewEarlyMonths: number
  home: HomeTariff
  /** Typical, not promised: every operator and site sets its own. */
  publicCharge: { acSen: number; dcSen: number }
  loan: {
    maxYears: number
    minDepositPercent: number
    /** Banks may still write flat-rate loans until this day. */
    flatEndsOn: string
    typicalNew: number
    typicalUsed: number
  }
  links: { roadTax: string; myJpjIos: string; myJpjAndroid: string; budi: string; ncd: string }
}

/** One engine or motor a generation was sold with. Volumes in ml, batteries in Wh. */
export interface CatalogueEngine {
  /** Tells two of the same car apart: `1.5`, `Premium 60 kWh`. */
  label: string
  /** Its own drawing, where it was sold with another roof than the rest of its shape. */
  look?: string
  power: Power
  cc?: number
  kw?: number
  tank?: number
  battery?: number
  range?: number
  ac?: number
  dc?: number
  grade?: Grade
  kmPerL?: number
  saloon?: boolean
  serviceKm?: number
  serviceMonths?: number
  oilKm?: number
  drive?: 'chain' | 'belt' | 'shaft'
}

/** The years a model kept one shape, which is one drawing. */
export interface CatalogueGen {
  look: string
  name: string
  from: number
  to?: number
  body: Body
  /** Length, width and height in mm. */
  dims?: number[]
  engines: CatalogueEngine[]
}

export interface CatalogueModel {
  id: string
  make: string
  name: string
  /** Another name it is known by, or was sold under: `Inokom Atos`. */
  alias?: string
  kind: VehicleKind
  /** Registered in Malaysia since 2000. Zero where JPJ publishes no count. */
  n: number
  rank: number
  /** The paint most of them wear. */
  paint: Paint
  gens: CatalogueGen[]
}

export interface Catalogue {
  makes: { id: string; name: string; kind: VehicleKind[]; n: number }[]
  models: CatalogueModel[]
}

/** A job a vehicle needs now and then, and what it usually takes. */
export interface CareJob {
  id: string
  car?: { powers: Power[]; km?: number; months?: number; price?: [number, number] }
  motorcycle?: { km?: number; months?: number; price?: [number, number] }
}

export interface ServicePriceList {
  make: string
  model?: string
  from?: number
  everyKm?: number
  date?: string
  visits: { km: number; sen: number; items?: string[] }[]
}

export interface CityToll {
  id: string
  name: string
  highway: string
  sen: number
  lat: number
  lon: number
}

export interface WeatherArea {
  id: string
  name: string
  lat: number
  lon: number
}

interface Allowance {
  vehicles: number
  scansPerMonth: number
}

/** What each tier gets. Enforced by the API Worker, shown on the paywall. */
export const FREE: Allowance = { vehicles: 2, scansPerMonth: 10 }
export const PRO: Allowance = { vehicles: 50, scansPerMonth: 1_000 }
/** People who can share one garage, its owner included. */
export const GARAGE_SEATS = 6
