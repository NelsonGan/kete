import {
  type Body,
  type CareJob,
  dayCost,
  type Grade,
  type PriceWeek,
  quoteForLitres,
  type Region,
  type Reminder,
  regionOfPlate,
  SHAPES,
  type VehicleKind,
} from '@kete/shared'

/** Bodies the app's plain drawings do not have, so another car's 3D one stands in. */
export const BORROWED = ['coupe', 'van', 'wagon'] as const
type Borrowed = (typeof BORROWED)[number]
/** What to show of a model with no 3D drawing, one for each sort of body. */
export type Shape = (typeof SHAPES)[Body] | Borrowed
export const isBorrowed = (body: Body): body is Borrowed =>
  (BORROWED as readonly Body[]).includes(body)
export const shapeOf = (body: Body): Shape => (isBorrowed(body) ? body : SHAPES[body])

/** One engine in one shape of a model, with what it costs to run worked out. */
export interface Ride {
  /** The model's, the same in every year. */
  id: string
  look: string
  name: string
  make: string
  /** `1.5`, or the size of the battery. */
  engine: string
  kind: VehicleKind
  /** What the maker claims, less what traffic takes off. km a litre, or km a kWh. */
  goes: number
  /** No figure of its own, so `goes` is an ordinary car's or motorcycle's. */
  typical: boolean
  /** Null for an electric one. */
  grade: Grade | null
  face: 'kuning' | 'malam' | 'perak' | 'jalan'
  paint: string
  plate: string
  /** A year of road tax in sen, by where it is registered. Null without an engine size. */
  tax: Record<'peninsular' | 'sabah' | 'sarawak', number | null>
  /** What its owner is reminded of from the first day, which is what wears out. */
  wears: Pick<Reminder, 'item' | 'every_km' | 'every_months'>[]
  drawing: Shape
  /** Length over height, of whichever drawing stands in until the 3D one is here. */
  aspect: number
  /** Share of the dial's width. */
  width: number
}

export interface Rates {
  week: PriceWeek
  quotaLitres: number
  /** Sen a kWh. */
  home: number
  ac: number
  dc: number
}

export type Supply = 'budi' | 'market' | 'home' | 'ac' | 'dc'
export const suppliesFor = (ride: Pick<Ride, 'grade'>): Supply[] =>
  // There is no quota for RON97, so there is nothing to choose.
  ride.grade === '97' ? ['market'] : ride.grade ? ['budi', 'market'] : ['home', 'ac', 'dc']

export interface Month {
  /** Fuel or charging, all of it. */
  energySen: number
  /** Litres or kWh, in thousandths. */
  units: number
  /** Sen a litre or a kWh, for what is within the quota. */
  rate: number
  /** Litres past the BUDI95 quota, and what one of those costs. */
  past: { ml: number; sen: number; rate: number } | null
  careSen: number
  taxSen: number | null
  taxYearSen: number | null
  region: keyof Ride['tax']
  totalSen: number
  senPerKm: number
}

const DAYS = 365 / 12

/**
 * What a month costs in one of the vehicles on this page.
 *
 * Every figure comes out of `packages/shared`, the same functions the app calls, so
 * the page and the app cannot disagree. What is here only puts a day into a month.
 */
export function monthOfDriving(
  ride: Ride,
  input: { km: number; supply: Supply; plate: string },
  rates: Rates,
  jobs: readonly CareJob[],
): Month {
  const region = regionOfPlate(input.plate) ?? 'peninsular'
  const units = Math.round((input.km / ride.goes) * 1000)
  let energySen: number
  let rate: number
  let past: Month['past'] = null
  if (ride.grade) {
    const quote = quoteForLitres(units, {
      week: rates.week,
      grade: ride.grade,
      region: region as Region,
      budiLeftMl: input.supply === 'budi' ? rates.quotaLitres * 1000 : 0,
    })
    energySen = quote.amount_sen
    rate = quote.price_sen
    const ml = units - quote.budi_ml
    if (quote.budi_ml > 0 && ml > 0)
      past = { ml, sen: Math.round((ml / 1000) * quote.market_sen), rate: quote.market_sen }
  } else {
    rate = input.supply === 'dc' ? rates.dc : input.supply === 'ac' ? rates.ac : rates.home
    energySen = Math.round((units / 1000) * rate)
  }
  const { asideSen } = dayCost({
    km: input.km / DAYS,
    energySenPerKm: 0,
    kind: ride.kind,
    reminders: ride.wears.map((w) => ({ ...w, enabled: true }) as Reminder),
    jobs,
    coverSen: 0,
    entries: [],
    now: 0,
  })
  const careSen = Math.round(asideSen * DAYS)
  const taxYearSen = ride.tax[region]
  const taxSen = taxYearSen === null ? null : Math.round(taxYearSen / 12)
  const totalSen = energySen + careSen + (taxSen ?? 0)
  return {
    energySen,
    units,
    rate,
    past,
    careSen,
    taxSen,
    taxYearSen,
    region,
    totalSen,
    senPerKm: totalSen / input.km,
  }
}

/** A drawing is this much wider than its vehicle, which leaves room for the shadow. */
export const ROOM = 1.2

/** How tall a drawing a thousand wide is: the vehicle, and its shadow under it. */
export const vehicleHeight = (ride: Ride) => Math.round(1000 / ROOM / ride.aspect / 0.94)

/** The ruler, in kilometres a month. */
export const KM = { min: 100, max: 3000, step: 50, start: 1500 } as const

/** One scale for every car, so a needle that is higher is a car that costs more. */
export const scaleOf = (kind: VehicleKind): number => (kind === 'car' ? 60_000 : 30_000)

/** Where the needle points. Past the end of the scale it rests on the pin. */
export const needleAt = (ride: Pick<Ride, 'kind'>, month: Pick<Month, 'energySen'>): number =>
  Math.min(1, month.energySen / scaleOf(ride.kind))
