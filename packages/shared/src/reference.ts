import type { HomeTariff } from './electricity.ts'
import type { QuotaStep } from './quota.ts'
import type { RoadTaxTables } from './road-tax.ts'
import type { Body, Grade, Power, VehicleKind } from './schema.ts'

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

/** A vehicle the app knows, with what it can fill in for its owner. */
export interface CatalogueVehicle {
  id: string
  kind: VehicleKind
  make: string
  model: string
  /** Tells two of the same model apart: `1.5`, `V2-V7`. */
  label: string
  from: number
  to?: number
  power: Power
  body: Body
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
  /** 5 is one you see on every street. */
  seen: number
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

export interface Allowance {
  vehicles: number
  scansPerMonth: number
}

/** What each tier gets. Enforced by the API Worker, shown on the paywall. */
export const FREE: Allowance = { vehicles: 2, scansPerMonth: 10 }
export const PRO: Allowance = { vehicles: 50, scansPerMonth: 1_000 }
/** People who can share one garage, its owner included. */
export const GARAGE_SEATS = 6
