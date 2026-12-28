import { energyAddedWh } from './energy.ts'
import { clockOf, dateOf, startOfDate, weekdayOf } from './time.ts'

/** TNB's domestic time-of-use option, in sen per kWh with everything included. */
export interface HomeTariff {
  peakSen: number
  offPeakSen: number
  /** Weekday hours charged at the peak rate, 24-hour clock. */
  peakFrom: number
  peakTo: number
  /** What a kWh costs without the time-of-use option. */
  flatSen: number
}

/** Weekends and public holidays are off-peak all day; holidays are not modelled. */
export function isPeak(at: number, tariff: HomeTariff): boolean {
  if (weekdayOf(dateOf(at)) >= 5) return false
  const { hour } = clockOf(at)
  return hour >= tariff.peakFrom && hour < tariff.peakTo
}

export function homeRate(at: number, tariff: HomeTariff, timeOfUse: boolean): number {
  if (!timeOfUse) return tariff.flatSen
  return isPeak(at, tariff) ? tariff.peakSen : tariff.offPeakSen
}

/** The next moment electricity is cheap: now, or when the peak hours end. */
export function nextOffPeak(now: number, tariff: HomeTariff): number {
  if (!isPeak(now, tariff)) return now
  return startOfDate(dateOf(now)) + tariff.peakTo * 3_600_000
}

export interface ChargePlan {
  startAt: number
  endAt: number
  storedWh: number
  energyWh: number
  costSen: number
}

/** Energy drawn from the wall is about a tenth more than reaches the battery. */
const WALL_LOSS = 1.1

export function planHomeCharge(input: {
  now: number
  fromPercent: number
  toPercent: number
  batteryWh: number
  chargerKw: number
  tariff: HomeTariff
  timeOfUse: boolean
}): ChargePlan {
  const storedWh = energyAddedWh(input.fromPercent, input.toPercent, input.batteryWh)
  const energyWh = storedWh * WALL_LOSS
  const startAt = input.timeOfUse ? nextOffPeak(input.now, input.tariff) : input.now
  const hours = energyWh / 1000 / input.chargerKw
  const endAt = startAt + hours * 3_600_000
  // Priced a quarter hour at a time, because a long charge can cross into the
  // next afternoon's peak.
  const step = 900_000
  let costSen = 0
  for (let at = startAt; at < endAt; at += step) {
    const slice = Math.min(step, endAt - at) / 3_600_000
    costSen += slice * input.chargerKw * homeRate(at, input.tariff, input.timeOfUse)
  }
  return { startAt, endAt, storedWh, energyWh: Math.round(energyWh), costSen: Math.round(costSen) }
}
