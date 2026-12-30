import { type CareStatus, careList } from './care.ts'
import { type CostSummary, costsBetween, monthRange } from './costs.ts'
import { averageKmPerKwh, type BatteryLevel, batteryLevel, type Leg, legsOf } from './energy.ts'
import {
  basisOf,
  estimatesOf,
  recentKmPerL,
  type Tank,
  type TankLevel,
  tankLevel,
  tanksOf,
} from './fuel.ts'
import {
  dailyKm,
  distanceBetween,
  type OdometerEstimate,
  odometerAt,
  type Reading,
  trustedReadings,
} from './odometer.ts'
import type { QuotaState } from './quota.ts'
import type { Entry, Reminder, Vehicle } from './schema.ts'
import { dateOf, type MonthString, monthOf } from './time.ts'

/** A figure and how much to believe it. */
interface Economy {
  value: number
  /**
   * `measured` from this vehicle's own tanks. `estimated` from how full its driver
   * said the tank was. `claimed` from the maker, less what
   * traffic takes off. `typical` when nothing is known at all.
   */
  from: 'measured' | 'estimated' | 'claimed' | 'typical'
}

/** Makers' figures come from a rolling road. About four fifths of it is real. */
const REAL_WORLD = 0.8
const TYPICAL = { car: 12.5, motorcycle: 38 }
const TYPICAL_EV = { car: 6.2, motorcycle: 28 }

export interface MonthSummary {
  month: MonthString
  costs: CostSummary
  km: number
  senPerKm: number | null
}

export interface VehicleSummary {
  readings: Reading[]
  daily: { km: number; known: boolean }
  odo: OdometerEstimate
  /** Full to full, which is measured. */
  tanks: Tank[]
  /** Fills with no measured figure, from how full the driver said the tank was. */
  estimates: Tank[]
  /** Fills with a level said, too soon after the last one for an estimate. */
  short: string[]
  kmPerL: Economy
  legs: Leg[]
  kmPerKwh: Economy
  level: TankLevel | null
  battery: BatteryLevel | null
  care: CareStatus[]
  month: MonthSummary
}

interface SummaryInput {
  vehicle: Vehicle
  /** This vehicle's entries, in any order. */
  entries: readonly Entry[]
  reminders: readonly Reminder[]
  now: number
  /** The maker's own figures, where the catalogue has them. */
  claimed?: { kmPerL?: number; rangeKm?: number }
}

/** Where the odometer was at an entry: what was typed, or the best estimate. */
export function entryOdometer(vehicle: Vehicle, readings: readonly Reading[]) {
  return (entry: Entry): number =>
    entry.odo_km !== null && entry.odo_source !== 'guess'
      ? entry.odo_km
      : odometerAt(vehicle, readings, entry.at).km
}

export function monthSummary(
  vehicle: Vehicle,
  entries: readonly Entry[],
  readings: readonly Reading[],
  month: MonthString,
  now: number,
): MonthSummary {
  const [from, to] = monthRange(month)
  const costs = costsBetween(entries, from, to)
  const km = distanceBetween(vehicle, readings, from, Math.min(to, Math.max(now, from)))
  // Under this there is not enough driving for "sen a km" to mean anything.
  return { month, costs, km, senPerKm: km >= 50 ? costs.totalSen / km : null }
}

/** Everything the app says about a vehicle, worked out in one place from its history. */
export const summarise = (input: SummaryInput): VehicleSummary =>
  summariseAhead(input, [input.now])[0] as VehicleSummary

/**
 * The same, as it will read at each of these moments if nothing more is logged.
 * The history is gone through once, because a week of summaries for every vehicle
 * is worked out each time something changes.
 */
export function summariseAhead(
  { vehicle, entries, reminders, now, claimed }: SummaryInput,
  moments: readonly number[],
): VehicleSummary[] {
  const past = entries.filter((e) => e.at <= now)
  const readings = trustedReadings(vehicle, past)
  const at = entryOdometer(vehicle, readings)

  const options = { kind: vehicle.kind, tankMl: vehicle.tank_ml }
  const tanks = tanksOf(past, options)
  const { estimates, short } = estimatesOf(past, options, tanks)
  const basis = basisOf(tanks, estimates)
  const own = recentKmPerL(basis.tanks)
  const kmPerL: Economy = own
    ? { value: own, from: basis.estimated ? 'estimated' : 'measured' }
    : claimed?.kmPerL
      ? { value: claimed.kmPerL * REAL_WORLD, from: 'claimed' }
      : { value: TYPICAL[vehicle.kind], from: 'typical' }

  const legs = legsOf(past, vehicle.battery_wh)
  const measuredEv = averageKmPerKwh(legs.slice(-8))
  const kmPerKwh: Economy = measuredEv
    ? { value: measuredEv, from: 'measured' }
    : claimed?.rangeKm && vehicle.battery_wh
      ? { value: (claimed.rangeKm / (vehicle.battery_wh / 1000)) * REAL_WORLD, from: 'claimed' }
      : { value: TYPICAL_EV[vehicle.kind], from: 'typical' }

  const electric = vehicle.power === 'ev'
  return moments.map((moment) => {
    const daily = dailyKm(vehicle, readings, moment)
    const odo = odometerAt(vehicle, readings, moment, daily.km)
    return {
      readings,
      daily,
      odo,
      tanks,
      estimates,
      short,
      kmPerL,
      legs,
      kmPerKwh,
      level:
        !electric && vehicle.tank_ml
          ? tankLevel(past, vehicle.tank_ml, odo.km, kmPerL.value, at)
          : null,
      battery:
        vehicle.battery_wh && (electric || vehicle.power === 'phev')
          ? batteryLevel(past, vehicle.battery_wh, kmPerKwh.value, odo.km, at)
          : null,
      care: careList(reminders, vehicle, past, {
        readings,
        kmNow: odo.km,
        dailyKm: daily.km,
        today: dateOf(moment),
        odometerAtEntry: at,
      }),
      month: monthSummary(vehicle, past, readings, monthOf(moment), moment),
    }
  })
}

/**
 * The one thing on the dial: whatever this vehicle runs out of first.
 *
 * Quota for a petrol or diesel car, because it is the dear one to run past.
 * Battery for an EV. Range for a motorcycle, whose tank is empty in days. A car
 * whose driver has no quota gets its range too.
 */
export type Gauge =
  | {
      kind: 'quota'
      value: number
      leftMl: number
      quotaMl: number
      resetsOn: string
      daysLeft: number
    }
  | { kind: 'battery'; value: number; percent: number; rangeKm: number; since: number | null }
  | { kind: 'range'; value: number; km: number; fullKm: number; known: boolean }

export function gaugeOf(
  vehicle: Vehicle,
  summary: VehicleSummary,
  quota: QuotaState | null,
): Gauge {
  if (vehicle.power === 'ev') {
    const battery = summary.battery
    const fullKm = ((vehicle.battery_wh ?? 0) / 1000) * summary.kmPerKwh.value
    return battery
      ? {
          kind: 'battery',
          value: battery.percent / 100,
          percent: battery.percent,
          rangeKm: battery.rangeKm,
          since: battery.since,
        }
      : { kind: 'battery', value: 1, percent: 100, rangeKm: Math.round(fullKm), since: null }
  }
  if (vehicle.kind === 'car' && quota && (vehicle.grade === '95' || vehicle.grade === 'diesel')) {
    return {
      kind: 'quota',
      value: quota.quotaMl ? quota.leftMl / quota.quotaMl : 0,
      leftMl: quota.leftMl,
      quotaMl: quota.quotaMl,
      resetsOn: quota.resetsOn,
      daysLeft: quota.daysLeft,
    }
  }
  const tank = vehicle.tank_ml ?? (vehicle.kind === 'car' ? 42_000 : 4_500)
  const fullKm = (tank / 1000) * summary.kmPerL.value
  const km = summary.level?.rangeKm ?? fullKm
  return {
    kind: 'range',
    value: fullKm ? Math.min(1, km / fullKm) : 0,
    km: Math.round(km),
    fullKm: Math.round(fullKm),
    known: summary.level?.known ?? false,
  }
}
