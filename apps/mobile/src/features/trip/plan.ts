import {
  budiPrice,
  type EvPlan,
  findRoute,
  type Highways,
  marketPrice,
  type PriceWeek,
  planEv,
  type QuotaState,
  type Reference,
  type Route,
  type Vehicle,
  type VehicleSummary,
} from '@kete/shared'
import { claimedFor } from '@/data'

/** The road network, read off the disk only when somebody plans a trip. */
export const loadHighways = (): Highways =>
  (require('@kete/data/highways') as { highways: Highways }).highways

interface TripCost {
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
    const ev = planEv({
      route,
      startPercent: 100,
      batteryWh: vehicle.battery_wh,
      peakKw: claimedFor(vehicle)?.engine.dc,
      // Expressway speed costs an EV about a sixth of its usual range.
      kmPerKwh: summary.kmPerKwh.value * 0.85,
      dcSen: reference.publicCharge.dcSen,
      homeSen: reference.home.flatSen,
    })
    const { energySen } = ev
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
  const budi = budiPrice(week, grade)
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
