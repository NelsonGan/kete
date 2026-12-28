import type { ChargePlace, Entry, EntryOf } from './schema.ts'
import { type MonthString, monthOf } from './time.ts'

type Charge = EntryOf<'charge'>

export const isCharge = (entry: Entry): entry is Charge => entry.kind === 'charge'

const byTime = (a: Entry, b: Entry) => a.at - b.at || (a.odo_km ?? 0) - (b.odo_km ?? 0)

/**
 * The stretch between two charges.
 *
 * With both battery levels known, the energy used is the drop between them.
 * Without them it is what the second charge put back, which is right as long as
 * people charge to about the same level, and evens out over a month either way.
 */
export interface Leg {
  entryId: string
  at: number
  km: number
  usedWh: number
  kmPerKwh: number
  measured: boolean
}

export function legsOf(entries: readonly Entry[], batteryWh: number | null): Leg[] {
  const charges = entries.filter(isCharge).sort(byTime)
  const legs: Leg[] = []
  let previous: Charge | null = null
  // What went in since the last reading, at charges logged without one.
  let between = 0
  // A small battery is a motorcycle's, which goes several times as far on a unit.
  const most = batteryWh && batteryWh > 15_000 ? 14 : 60
  for (const charge of charges) {
    const km = charge.odo_source === 'guess' ? null : charge.odo_km
    if (previous && km !== null && previous.odo_km !== null && km > previous.odo_km) {
      const drop =
        previous.detail.soc_to !== null && charge.detail.soc_from !== null && batteryWh
          ? ((previous.detail.soc_to - charge.detail.soc_from) / 100) * batteryWh + between
          : null
      const used = drop !== null && drop > 0 ? drop : charge.detail.energy_wh + between
      const distance = km - previous.odo_km
      const kmPerKwh = distance / (used / 1000)
      // Outside this a charge is missing or a level was mistyped.
      if (used > 0 && kmPerKwh > 1.5 && kmPerKwh < most) {
        legs.push({
          entryId: charge.id,
          at: charge.at,
          km: distance,
          usedWh: used,
          kmPerKwh,
          measured: drop !== null && drop > 0,
        })
      }
    }
    if (km !== null) {
      previous = charge
      between = 0
    } else {
      between += charge.detail.energy_wh
    }
  }
  return legs
}

export function averageKmPerKwh(legs: readonly Leg[]): number | null {
  const used = legs.reduce((sum, l) => sum + l.usedWh, 0)
  return used === 0 ? null : legs.reduce((sum, l) => sum + l.km, 0) / (used / 1000)
}

export function monthlyKmPerKwh(legs: readonly Leg[]): { month: MonthString; kmPerKwh: number }[] {
  const months = new Map<MonthString, Leg[]>()
  for (const leg of legs) {
    const month = monthOf(leg.at)
    months.set(month, [...(months.get(month) ?? []), leg])
  }
  return [...months.entries()]
    .map(([month, list]) => ({ month, kmPerKwh: averageKmPerKwh(list) as number }))
    .sort((a, b) => (a.month < b.month ? -1 : 1))
}

export interface BatteryLevel {
  percent: number
  rangeKm: number
  /** The charge the estimate starts from. */
  since: number
}

/** About how full the battery is, from the last charge and the distance since. */
export function batteryLevel(
  entries: readonly Entry[],
  batteryWh: number,
  kmPerKwh: number,
  kmNow: number,
  odometerAtEntry: (entry: Entry) => number,
): BatteryLevel | null {
  const last = entries
    .filter(isCharge)
    .sort(byTime)
    .findLast((c) => c.detail.soc_to !== null)
  if (!last || last.detail.soc_to === null) return null
  const km = Math.max(0, kmNow - odometerAtEntry(last))
  const usedPercent = (((km / kmPerKwh) * 1000) / batteryWh) * 100
  // Nobody drives an EV to nothing. Below a tenth the driver has charged
  // without logging it, and "about 10%" is a better prompt than zero.
  // Rounded before the range is worked out, so the two figures on screen agree.
  const percent = Math.round(
    Math.max(Math.min(10, last.detail.soc_to), last.detail.soc_to - usedPercent),
  )
  return {
    percent,
    rangeKm: Math.round(((percent / 100) * batteryWh * kmPerKwh) / 1000),
    since: last.at,
  }
}

export interface PlaceShare {
  place: ChargePlace
  energyWh: number
  amountSen: number
  /** Cost per kilometre when charging here, at this car's own efficiency. */
  senPerKm: number | null
}

/** Where the electricity came from, and what a kilometre costs on each. */
export function chargeShares(entries: readonly Entry[], kmPerKwh: number | null): PlaceShare[] {
  const shares = new Map<ChargePlace, PlaceShare>()
  for (const charge of entries.filter(isCharge)) {
    const share = shares.get(charge.detail.place) ?? {
      place: charge.detail.place,
      energyWh: 0,
      amountSen: 0,
      senPerKm: null,
    }
    share.energyWh += charge.detail.energy_wh
    share.amountSen += charge.amount_sen
    shares.set(charge.detail.place, share)
  }
  return (['home', 'ac', 'dc'] as const).flatMap((place) => {
    const share = shares.get(place)
    if (!share || share.energyWh === 0) return []
    const perKwh = share.amountSen / (share.energyWh / 1000)
    return [{ ...share, senPerKm: kmPerKwh ? perKwh / kmPerKwh : null }]
  })
}

/**
 * Minutes from one battery level to another.
 *
 * Fast charging holds its peak to a little past half, then eases off and crawls
 * past 80%, because that is how the cells take it. The curve here is the usual
 * shape for a car whose peak is `peakKw`; it is for "about 25 minutes", never
 * for a promise.
 */
export function chargeCurveKw(percent: number, peakKw: number): number {
  if (percent < 5) return peakKw * 0.6
  if (percent <= 50) return peakKw
  if (percent <= 80) return peakKw * (1 - ((percent - 50) / 30) * 0.45)
  return Math.max(peakKw * 0.08, peakKw * (0.55 - ((percent - 80) / 20) * 0.45))
}

export const isFastCharge = (kw: number) => kw >= 25

export function energyAddedWh(from: number, to: number, batteryWh: number): number {
  return Math.round((Math.max(0, to - from) / 100) * batteryWh)
}

export function chargeCostSen(wh: number, senPerKwh: number): number {
  return Math.round((wh * senPerKwh) / 1000)
}

// The timer and the estimate traverse the same half-percent intervals. Keep
// the interval boundaries fixed even when resuming part way through one.
function followCharge(
  from: number,
  to: number,
  batteryWh: number,
  kw: number,
  fast: boolean,
  hours = Infinity,
) {
  let percent = from
  let elapsed = 0
  while (percent < to && kw > 0 && batteryWh > 0) {
    const boundary = Math.floor(percent * 2) / 2
    const next = Math.min(to, boundary + 0.5)
    const power = fast ? chargeCurveKw(boundary + 0.25, kw) : kw
    const duration = ((next - percent) * batteryWh) / 100_000 / power
    if (elapsed + duration > hours) {
      percent += ((next - percent) * (hours - elapsed)) / duration
      elapsed = hours
      break
    }
    elapsed += duration
    percent = next
  }
  return { percent, hours: elapsed }
}

export function chargeMinutes(
  from: number,
  to: number,
  batteryWh: number,
  powerKw: number,
  fast = isFastCharge(powerKw),
): number {
  return Math.round(followCharge(from, to, batteryWh, powerKw, fast).hours * 60)
}

export interface ChargingSession {
  vehicleId: string
  startedAt: number
  from: number
  target: number
  kw: number
  priceSen: number
  /** The plug decides, even when the car limits its power. Absent on older timers. */
  fast?: boolean
}

export function chargedTo(session: ChargingSession, batteryWh: number, at: number) {
  const { kw, from, target, startedAt, priceSen, fast = isFastCharge(kw) } = session
  const hours = Math.max(0, (at - startedAt) / 3_600_000)
  const { percent } = followCharge(from, 100, batteryWh, kw, fast, hours)
  const wh = energyAddedWh(from, percent, batteryWh)
  return {
    percent,
    wh,
    fast,
    kw: percent >= 100 ? 0 : fast ? chargeCurveKw(percent, kw) : kw,
    spentSen: chargeCostSen(wh, priceSen),
    minutesLeft: chargeMinutes(percent, target, batteryWh, kw, fast),
  }
}
