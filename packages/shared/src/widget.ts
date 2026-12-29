import type { CareStatus } from './care.ts'
import { type CostGroup, progressTicks, shareTicks } from './costs.ts'
import { formatKm, formatLitres, formatSen, ringgit } from './format.ts'
import type { QuotaState } from './quota.ts'
import { coverState } from './road-tax.ts'
import type { Face, Vehicle } from './schema.ts'
import { type Gauge, gaugeOf, type VehicleSummary } from './summary.ts'
import { DAY_MS, type DateString, dateOf, type MonthString, startOfDate } from './time.ts'

/**
 * What the home screen and lock screen widgets draw.
 *
 * A widget runs without the app: it has no history to work from and no translations.
 * So everything arrives finished, words included, with a page for each day of the
 * week ahead. A phone that is not opened still shows that day's figure.
 */
export interface WidgetSnapshot {
  /** Raised only when an older widget could no longer read this. */
  version: 1
  /** The vehicle showing in the app, for a widget that was not told which. */
  current: string | null
  vehicles: WidgetVehicle[]
  /** Shown when nothing is due. */
  nothingDue: string
}

interface WidgetVehicle {
  id: string
  name: string
  plate: string
  face: Face
  days: WidgetDay[]
}

interface WidgetDay {
  /** Midnight in Malaysia, when this page takes over. */
  from: number
  dial: WidgetDial
  next: WidgetNext | null
  month: WidgetMonth
}

interface WidgetDial {
  label: string
  value: string
  unit: string
  /** 0 to 1. */
  fraction: number
  /** One line for the lock screen, and the longer one where it fits. */
  line: string
  longLine: string
}

interface WidgetNext {
  kind: 'care' | 'cover'
  title: string
  /** `17 days`, `1,370 km`. */
  left: string
  tone: 'late' | 'soon' | 'later'
  /** Lit ticks out of `NEXT_TICKS`. */
  ticks: number
  total: number
}

interface WidgetMonth {
  title: string
  rm: string
  sen: string
  /** Null until there is enough driving for it to mean anything. */
  perKm: string | null
  total: number
  groups: { group: CostGroup; label: string; ticks: number }[]
}

/** Everything the widgets say, handed in because the languages live in the app. */
export interface WidgetWords {
  nothingDue: string
  vehicle: (vehicle: Vehicle) => string
  gauge: (
    kind: 'quota' | 'diesel' | 'battery' | 'range',
    value: string,
  ) => { label: string; line: string }
  resetsIn: (days: number) => string
  aboutKm: (km: string) => string
  care: (status: CareStatus) => string
  careLeft: (status: CareStatus) => string
  cover: (what: 'both' | 'insurance' | 'road_tax') => string
  coverLeft: (days: number) => string
  month: (month: MonthString, today: DateString) => string
  senPerKm: (sen: string) => string
  group: (group: CostGroup, electric: boolean) => string
}

/** Today and the seven days after it. */
const PAGES = 8
const NEXT_TICKS = 22
const MONTH_TICKS = 60
const YEAR_DAYS = 365

/** The same time of day on each day a snapshot covers, starting now. */
export const widgetMoments = (now: number): number[] =>
  Array.from({ length: PAGES }, (_, i) => now + i * DAY_MS)

interface WidgetInput {
  current: string | null
  vehicles: {
    vehicle: Vehicle
    /** One for each of `widgetMoments`. */
    days: { at: number; summary: VehicleSummary; quota: QuotaState | null }[]
  }[]
}

export function widgetSnapshot(
  { current, vehicles }: WidgetInput,
  words: WidgetWords,
): WidgetSnapshot {
  return {
    version: 1,
    current,
    nothingDue: words.nothingDue,
    vehicles: vehicles.map(({ vehicle, days }) => ({
      id: vehicle.id,
      name: words.vehicle(vehicle),
      plate: vehicle.plate,
      face: vehicle.face,
      days: days.map(({ at, summary, quota }) => {
        const today = dateOf(at)
        return {
          from: startOfDate(today),
          dial: dialOf(vehicle, gaugeOf(vehicle, summary, quota), words),
          next: nextUp(vehicle, summary.care[0] ?? null, today, words),
          month: monthOn(vehicle, summary, today, words),
        }
      }),
    })),
  }
}

function dialOf(vehicle: Vehicle, gauge: Gauge, words: WidgetWords): WidgetDial {
  const [kind, value, unit, more] =
    gauge.kind === 'quota'
      ? ([
          vehicle.grade === 'diesel' ? 'diesel' : 'quota',
          formatLitres(Math.round(gauge.leftMl / 1000) * 1000),
          'L',
          words.resetsIn(gauge.daysLeft),
        ] as const)
      : gauge.kind === 'battery'
        ? (['battery', String(gauge.percent), '%', words.aboutKm(formatKm(gauge.rangeKm))] as const)
        : (['range', formatKm(gauge.km), 'km', null] as const)
  const { label, line } = words.gauge(kind, value)
  return {
    label,
    // Always worked out, never read off anything.
    value: `~${value}`,
    unit,
    fraction: Math.max(0, Math.min(1, gauge.value)),
    line,
    longLine: more ? `${line}, ${more}` : line,
  }
}

/** Whichever falls due first: a job, or the paper that keeps the vehicle on the road. */
function nextUp(
  vehicle: Vehicle,
  care: CareStatus | null,
  today: DateString,
  words: WidgetWords,
): WidgetNext | null {
  const { insurance_until: insurance, road_tax_until: tax } = vehicle
  const until = [insurance, tax].filter((d) => d !== null).sort()[0]
  const cover = until ? coverState(until, today) : null
  if (cover && (!care || cover.daysLeft <= care.daysLeft)) {
    return {
      kind: 'cover',
      title: words.cover(
        insurance === tax ? 'both' : until === insurance ? 'insurance' : 'road_tax',
      ),
      left: words.coverLeft(cover.daysLeft),
      tone: cover.status === 'expired' ? 'late' : cover.status === 'soon' ? 'soon' : 'later',
      // Both are sold by the year. The last day still has a tick to go.
      ticks:
        cover.status === 'expired'
          ? NEXT_TICKS
          : progressTicks(Math.min(0.99, 1 - cover.daysLeft / YEAR_DAYS), NEXT_TICKS),
      total: NEXT_TICKS,
    }
  }
  if (!care) return null
  return {
    kind: 'care',
    title: words.care(care),
    left: words.careLeft(care),
    tone: care.urgency === 'overdue' ? 'late' : care.urgency,
    ticks: progressTicks(care.progress, NEXT_TICKS),
    total: NEXT_TICKS,
  }
}

function monthOn(
  vehicle: Vehicle,
  { month }: VehicleSummary,
  today: DateString,
  words: WidgetWords,
): WidgetMonth {
  const { groups, totalSen } = month.costs
  const ticks = shareTicks(
    groups.map((g) => g.sen),
    MONTH_TICKS,
  )
  const { rm, sen } = ringgit(totalSen)
  return {
    title: words.month(month.month, today),
    rm,
    sen,
    // Nothing spent yet is not a cheap kilometre.
    perKm: month.senPerKm && totalSen > 0 ? words.senPerKm(formatSen(month.senPerKm)) : null,
    total: MONTH_TICKS,
    groups: groups.map(({ group }, i) => ({
      group,
      label: words.group(group, vehicle.power === 'ev'),
      ticks: ticks[i] as number,
    })),
  }
}
