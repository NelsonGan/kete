import type { ServicePlan, ServicePriceList } from './reference.ts'
import type { Vehicle } from './schema.ts'

/** The name a part has in the data when the maker gives one price for all of them. */
export const ALL_PARTS = 'Parts'

/**
 * What a vehicle's maker charges for each service, for holding against a bill.
 *
 * It is a list price at the maker's own centres. A workshop may well ask less.
 */

export interface ServicePart {
  name: string
  /** The app's own job, when it is one. */
  job: string | null
  sen: number | null
}

export interface ServiceVisit {
  km: number
  months: number | null
  sen: number
  parts: ServicePart[]
  labourSen: number
  taxSen: number
  /** Taken off when the visit is bought as the maker's package. */
  offSen: number
}

const plain = (text: string | null) => (text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '')

type Car = Pick<Vehicle, 'kind' | 'make' | 'model' | 'year' | 'cc' | 'power' | 'region'>

type Offer = Pick<
  ServicePlan,
  'make' | 'model' | 'name' | 'from' | 'to' | 'cc' | 'power' | 'region'
> & {
  kind?: 'motorcycle'
}

/** How far a list's years are from the car's. */
function yearsOff({ from, to }: Offer, year: number | null): number {
  if (year === null) return 0
  if (from !== undefined && year < from) return from - year
  if (to !== undefined && year > to) return year - to
  return 0
}

/** Engines within this of each other are the same size: 1,496 is a 1.5. */
const SAME_CC = 60

function engineFits(car: Car, { cc }: Offer): boolean {
  if (!cc) return true
  // An electric ZS is not the 1.5 Turbo sold under the same name.
  if (car.power === 'ev') return false
  return !car.cc || Math.abs(cc - car.cc) <= SAME_CC
}

const fuelFits = (car: Car, { power }: Offer): boolean => !power || power === car.power

/**
 * Everything the maker has for this model where it is driven, the likeliest first.
 * One for another engine or fuel is still offered, after the rest, because the
 * maker's word for a version is not always ours.
 */
function offersFor<T extends Offer>(car: Car, offers: readonly T[]): T[] {
  if (!car.make || !car.model) return []
  const here = {
    peninsular: ['peninsular', 'mainland'],
    langkawi: ['peninsular'],
    sabah: ['east'],
    sarawak: ['east'],
    labuan: ['east'],
  }[car.region]
  // Another year is another shape, which matters more than the engine in it.
  const off = (offer: T) =>
    Math.min(99, yearsOff(offer, car.year)) * 100 +
    (fuelFits(car, offer) ? 0 : 10) +
    (engineFits(car, offer) ? 0 : 1)
  return (
    offers
      .filter(
        (offer) =>
          (offer.kind ?? 'car') === car.kind &&
          plain(offer.make) === plain(car.make) &&
          plain(offer.model) === plain(car.model) &&
          (!offer.region || here.includes(offer.region)),
      )
      .map((offer, i) => ({ offer, i, off: off(offer) }))
      // The plain Z650 before the RS, for a driver whose car does not say which.
      .sort(
        (x, y) =>
          x.off - y.off || Number(x.offer.name !== '') - Number(y.offer.name !== '') || x.i - y.i,
      )
      .map(({ offer }) => offer)
  )
}

export const serviceListsFor = (car: Car, lists: readonly ServicePriceList[]): ServicePriceList[] =>
  offersFor(car, lists)

/** The plans this very car can have. */
export const servicePlansFor = (car: Car, plans: readonly ServicePlan[]): ServicePlan[] =>
  offersFor(car, plans).filter((plan) => serviceListFits(car, plan))

/** What one service comes to inside a plan, when the maker says how many there are. */
export const planEachSen = ({ sen, services }: ServicePlan): number | null =>
  services ? Math.round(sen / services) : null

export const planYears = ({ months }: ServicePlan): number | null =>
  months ? Math.round(months / 12) : null

/** Whether the likeliest list is for this very engine, fuel and year. */
export const serviceListFits = (car: Car, list: Offer): boolean =>
  engineFits(car, list) && fuelFits(car, list) && yearsOff(list, car.year) === 0

/**
 * What to say of a visit without a price beside every part: that nothing is
 * replaced, that only the total is known, or nothing.
 */
export function visitNote(visit: ServiceVisit): 'check' | 'total' | null {
  if (visit.parts.some((p) => p.sen !== null)) return null
  const work = visit.labourSen + visit.taxSen - visit.offSen
  if (!visit.parts.length && work === visit.sen) return 'check'
  return visit.sen ? 'total' : null
}

/** The list, opened up into visits. */
export function serviceVisits(list: ServicePriceList): ServiceVisit[] {
  return list.visits.flatMap(([km, months, bill]) => {
    const found = list.bills[bill]
    if (!found) return []
    const [sen, lines, labourSen = 0, taxSen = 0, offSen = 0] = found
    const parts = lines.flatMap((i) => {
      const part = list.parts[i]
      return part ? [{ name: part[0], job: part[1], sen: part[2] }] : []
    })
    return [{ km, months, sen, parts, labourSen, taxSen, offSen }]
  })
}

/**
 * The maker's price for the service at this many kilometres, for naming beside a
 * reminder or a bill without asking which version the car is.
 *
 * Null unless every list that could be this car's has the visit and agrees on what
 * it costs. Null too where a figure on its own would mislead: the visit is free for
 * the first owner, oil or another job is charged on top, a version's
 * sheet could not be read, or the car is on an island
 * that pays no service tax.
 */
export function officialService(
  car: Car,
  km: number,
  lists: readonly ServicePriceList[],
): { sen: number; noTax: boolean } | null {
  if (car.region === 'langkawi' || car.region === 'labuan') return null
  const fitting = serviceListsFor(car, lists).filter((list) => serviceListFits(car, list))
  const prices = fitting.map((list) => {
    const visit = list.visits.find((v) => v[0] === km)
    return (visit && !list.extra && !list.unsure && list.bills[visit[2]]?.[0]) || 0
  })
  const [sen] = prices
  if (!sen || prices.some((price) => price !== sen)) return null
  return { sen, noTax: fitting.some((list) => list.noTax) }
}

/** The next visit still to come, or -1 past the end of the list. */
export const nextVisit = (visits: readonly ServiceVisit[], km: number): number =>
  visits.findIndex((v) => v.km > km)
