import {
  budiPrice,
  chargeMinutes,
  type EvPlan,
  findRoute,
  type Highways,
  isEast,
  marketPrice,
  type PriceWeek,
  planEv,
  type QuotaState,
  type Reference,
  type Route,
  type Vehicle,
  type VehicleSummary,
} from '@kete/shared'

/** The road network, read off the disk only when somebody plans a trip. */
export const loadHighways = (): Highways =>
  (require('@kete/data/highways') as { highways: Highways }).highways

export interface TripCost {
  route: Route
  km: number
  hours: number
  energySen: number
  tollSen: number
  totalSen: number
  /** For a petrol vehicle: how much it burns, and how often it has to stop for more. */
  litres: number | null
  stops: number
  quotaLitres: number | null
  ev: EvPlan | null
}

/**
 * What a drive costs in this vehicle, one way. Built from the shared pieces so a
 * tank burns here at the rate it does everywhere else in the app.
 */
export function planTrip(input: {
  from: string
  to: string
  vehicle: Vehicle
  summary: VehicleSummary
  week: PriceWeek
  quota: QuotaState | null
  reference: Reference
}): TripCost | null {
  const { vehicle, summary, week, quota, reference } = input
  const route = findRoute(loadHighways(), input.from, input.to)
  if (!route) return null
  // Motorcycles pass free on every expressway but a couple of bridges.
  const tollSen = vehicle.kind === 'motorcycle' ? 0 : route.tollSen
  const base = { route, km: route.km, hours: route.hours, tollSen }

  if (vehicle.power === 'ev') {
    const battery = vehicle.battery_wh ?? 50_000
    // Expressway speed costs an EV about a sixth of its usual range.
    const kmPerKwh = summary.kmPerKwh.value * 0.85
    const ev = planEv({ route, startPercent: 100, batteryWh: battery, kmPerKwh })
    const added = ev.charges.reduce((sum, c) => sum + (c.toPercent - c.fromPercent), 0)
    const used = route.km / kmPerKwh
    const fast = ((added / 100) * battery) / 1000
    const energySen = Math.round(
      fast * reference.publicCharge.dcSen + Math.max(0, used - fast) * reference.home.flatSen,
    )
    return {
      ...base,
      energySen,
      totalSen: energySen + tollSen,
      litres: null,
      stops: ev.charges.length,
      quotaLitres: null,
      ev,
    }
  }

  const litres = route.km / summary.kmPerL.value
  const grade = vehicle.grade ?? '95'
  const budi = isEast(vehicle.region) && grade === 'diesel' ? null : budiPrice(week, grade)
  const covered = budi !== null && quota ? Math.min(litres, quota.leftMl / 1000) : 0
  const energySen = Math.round(
    covered * (budi ?? 0) + (litres - covered) * marketPrice(week, grade, vehicle.region),
  )
  const tank = (vehicle.tank_ml ?? (vehicle.kind === 'car' ? 40_000 : 4_500)) / 1000
  return {
    ...base,
    energySen,
    totalSen: energySen + tollSen,
    litres,
    // Nobody runs a tank to its last tenth on a highway.
    stops: Math.max(0, Math.ceil(litres / (tank * 0.9)) - 1),
    quotaLitres: covered > 0 ? covered : null,
    ev: null,
  }
}

export const chargeStopMinutes = (vehicle: Vehicle, from: number, to: number, kw: number) =>
  chargeMinutes(from, to, vehicle.battery_wh ?? 50_000, kw, true)
