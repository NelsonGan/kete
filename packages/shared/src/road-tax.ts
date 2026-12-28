import type { Body, Region, Vehicle } from './schema.ts'
import { addMonths, type DateString, daysBetween } from './time.ts'

/**
 * Road tax (LKM), from the bands JPJ publishes. The bands are data, in
 * `packages/data`, so a budget change is a data change.
 */
export interface Band {
  /** Inclusive upper limit in cc, or kW for an EV. Null for the last band. */
  upTo: number | null
  baseSen: number
  /** Added for each unit above `over`. */
  perUnitSen: number
  over: number
}

interface IslandRates {
  car: { upTo: number; baseSen: number; percent: number }
  motorcycle: { upTo: number; percent: number }
  evPercent: number
}

export interface RoadTaxTables {
  islands: Record<'langkawi' | 'labuan', IslandRates>
  car: Record<'peninsular' | 'eastMalaysia', { saloon: Band[]; nonSaloon: Band[] }>
  motorcycle: Record<'peninsular' | 'eastMalaysia', Band[]>
  ev: { car: Band[]; motorcycle: Band[] }
}

export function applyBands(bands: readonly Band[], amount: number): number | null {
  const band = bands.find((b) => b.upTo === null || amount <= b.upTo)
  if (!band) return null
  return Math.round(band.baseSen + Math.max(0, amount - band.over) * band.perUnitSen)
}

/** JPJ taxes sedans, hatchbacks, coupes and wagons as saloons and the rest higher. */
export function isSaloon(body: Body): boolean {
  return body === 'hatch' || body === 'sedan' || body === 'coupe' || body === 'wagon'
}

type Taxed = Pick<Vehicle, 'kind' | 'power' | 'body' | 'cc' | 'motor_kw' | 'region' | 'saloon'>

/** A year's road tax for a privately owned vehicle, or null without its engine size. */
export function roadTaxSen(vehicle: Taxed, tables: RoadTaxTables): number | null {
  const { region, kind, cc, motor_kw } = vehicle
  const island = region === 'langkawi' || region === 'labuan' ? tables.islands[region] : null
  const portion = (sen: number | null, percent = 100) =>
    sen === null ? null : Math.round((sen * percent) / 100)
  if (vehicle.power === 'ev') {
    return motor_kw === null
      ? null
      : portion(applyBands(tables.ev[kind], motor_kw), island?.evPercent)
  }
  if (cc === null) return null
  const side = regionTable(region)
  const saloon = vehicle.saloon ?? isSaloon(vehicle.body)
  const bands =
    kind === 'motorcycle'
      ? tables.motorcycle[side]
      : tables.car[side][saloon ? 'saloon' : 'nonSaloon']
  const rate = applyBands(bands, cc)
  if (!island) return rate
  if (cc <= island[kind].upTo) return kind === 'car' ? island.car.baseSen : rate
  return portion(rate, island[kind].percent)
}

export const regionTable = (region: Region): 'peninsular' | 'eastMalaysia' =>
  region === 'peninsular' || region === 'langkawi' ? 'peninsular' : 'eastMalaysia'

export interface CoverState {
  until: DateString
  daysLeft: number
  /** The first day it can be renewed without losing any of what is left. */
  renewFrom: DateString
  canRenew: boolean
  status: 'expired' | 'soon' | 'renewable' | 'fine'
}

/** Road tax and insurance can both be renewed up to two months early. */
export function coverState(until: DateString, today: DateString, earlyMonths = 2): CoverState {
  const daysLeft = daysBetween(today, until)
  const renewFrom = addMonths(until, -earlyMonths)
  const canRenew = today >= renewFrom
  return {
    until,
    daysLeft,
    renewFrom,
    canRenew,
    status: daysLeft < 0 ? 'expired' : daysLeft <= 14 ? 'soon' : canRenew ? 'renewable' : 'fine',
  }
}

/** The next no-claim discount after a year without a claim. */
export function nextNcd(steps: readonly number[], current: number): number {
  const sorted = [...steps].sort((a, b) => a - b)
  return sorted.find((step) => step > current + 0.01) ?? (sorted.at(-1) as number)
}

/**
 * About what the next premium will be, from the last one. Everything else held
 * still, a bigger discount scales the premium by what is left after it.
 */
export function premiumAfterNcd(lastSen: number, current: number, next: number): number {
  return Math.round((lastSen * (100 - next)) / (100 - current))
}
