import type { CareStatus } from './care.ts'
import { type CostGroup, progressTicks, shareTicks } from './costs.ts'
import { formatAmount, formatKm, formatLitres, formatSen, ringgit } from './format.ts'
import { litrePrice, nextPriceDate, type PriceWeek, pricesOn } from './prices.ts'
import type { QuotaState } from './quota.ts'
import { coverState } from './road-tax.ts'
import { type Face, GRADES, type Grade, type Vehicle } from './schema.ts'
import { type Gauge, gaugeOf, type VehicleSummary } from './summary.ts'
import { DAY_MS, type DateString, dateOf, type MonthString, startOfDate } from './time.ts'
import type { WidgetAction, WidgetPrefs } from './widget-prefs.ts'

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
  /** Where a vehicle was left, or null while none is parked. */
  parked: WidgetParked | null
  notParked: { title: string; line: string }
}

interface WidgetVehicle {
  id: string
  name: string
  plate: string
  evPlate: boolean
  cycle: boolean
  electric: boolean
  face: Face
  /** The buttons it has, which follow what it runs on. */
  actions: { action: WidgetAction; label: string; group: CostGroup | null; path: string }[]
  days: WidgetDay[]
}

interface WidgetParked {
  vehicle: string
  /** Milliseconds. */
  at: number
  until: number | null
  title: string
  where: string | null
  since: string
  /** `Paid until 4:15 pm`, and what to say once it has passed. */
  untilLine: string | null
  over: string
}

interface WidgetDay {
  /** Midnight in Malaysia, when this page takes over. */
  from: number
  dial: WidgetDial
  next: WidgetNext | null
  month: WidgetMonth
  car: WidgetFigure | null
  tank: WidgetTank
  odometer: WidgetOdometer
  prices: WidgetPrices | null
  /** Beside the dial on the largest size: how far, what is due, and the month. */
  facts: WidgetFact[]
}

interface WidgetFact {
  label: string
  value: string
}

interface WidgetFigure {
  label: string
  value: string
  unit: string
}

interface WidgetTank extends WidgetFigure {
  /** 0 to 1. How much of the vehicle keeps its paint. */
  fraction: number
  low: boolean
  /** The other way of saying it: litres beside kilometres. */
  also: string
}

interface WidgetOdometer {
  label: string
  /** One for each drum, or null while nobody has said. */
  digits: string | null
  value: string
  /** Worked out since the last reading, so the last drum stands between two numbers. */
  guess: boolean
  line: string | null
}

interface WidgetPrices {
  title: string
  /** The one shown where there is room for one. */
  main: Grade
  rows: {
    grade: Grade
    name: string
    price: string
    /** `+3 sen`, or null when it did not move. */
    change: string | null
    up: boolean
  }[]
  unit: string
  /** Until when, or that newer ones are out and not here yet. */
  note: string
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
  /** What the longer one adds, under the number where there is room. */
  detail: string | null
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
  groups: { group: CostGroup; label: string; ticks: number; amount: string }[]
  /** The same in two and in three lines, the last of them taking in the rest. */
  short: WidgetFact[][]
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
  more: (count: number) => string
  group: (group: CostGroup, electric: boolean) => string
  /** Null while there is nothing to go by. */
  odometer: (vehicle: Vehicle, summary: VehicleSummary) => string | null
  odometerLabel: (month: boolean) => string
  monthKm: (km: string) => string
  litres: (litres: string) => string
  prices: {
    title: string
    unit: string
    grade: (grade: Grade, budi: boolean) => string
    sen: (sen: number) => string
    until: (date: DateString) => string
    newer: string
  }
  parked: {
    title: string
    none: string
    save: string
    since: (at: number) => string
    until: (at: number) => string
    over: string
  }
  action: (action: WidgetAction, electric: boolean) => string
}

/** Today and the seven days after it. */
const PAGES = 8
const NEXT_TICKS = 22
const MONTH_TICKS = 60
const YEAR_DAYS = 365
/** About a warning lamp's worth. */
const LOW = 0.15
const DRUMS = 6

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
  prefs: WidgetPrefs
  prices: readonly PriceWeek[]
  parked: { vehicleId: string; at: number; until: number | null; where: string | null } | null
}

export function widgetSnapshot(
  { current, vehicles, prefs, prices, parked }: WidgetInput,
  words: WidgetWords,
): WidgetSnapshot {
  return {
    version: 1,
    current,
    nothingDue: words.nothingDue,
    parked: parked && {
      vehicle: parked.vehicleId,
      at: parked.at,
      until: parked.until,
      title: words.parked.title,
      where: parked.where,
      since: words.parked.since(parked.at),
      untilLine: parked.until === null ? null : words.parked.until(parked.until),
      over: words.parked.over,
    },
    notParked: { title: words.parked.none, line: words.parked.save },
    vehicles: vehicles.map(({ vehicle, days }) => ({
      id: vehicle.id,
      name: words.vehicle(vehicle),
      plate: vehicle.plate,
      evPlate: vehicle.ev_plate,
      cycle: vehicle.kind === 'motorcycle',
      electric: vehicle.power === 'ev',
      face: vehicle.face,
      actions: prefs.log.actions.map((action) => actionOf(action, vehicle, words)),
      days: days.map(({ at, summary, quota }) => {
        const today = dateOf(at)
        const first = gaugeOf(vehicle, summary, quota)
        // Without a quota to go by, the gauge is what is in the tank or the battery.
        const tank = gaugeOf(vehicle, summary, null)
        const dial = prefs.dial.show === 'range' ? tank : first
        const total = odometerOn(vehicle, summary, 'total', words)
        const due = nextUp(vehicle, summary.care[0] ?? null, today, 'first', words)
        const month = monthOn(vehicle, summary, today, words)
        return {
          from: startOfDate(today),
          dial: dialOf(vehicle, dial, words),
          next: nextUp(vehicle, summary.care[0] ?? null, today, prefs.next.show, words),
          month,
          car: carOn(vehicle, summary, dial, prefs.car.show, words),
          tank: tankOf(vehicle, tank, summary, prefs.tank.show, words),
          odometer: odometerOn(vehicle, summary, prefs.odometer.show, words),
          prices: pricesFor(vehicle, prices, today, prefs.prices.grade, quota !== null, words),
          facts: [
            { label: total.label, value: total.value },
            due ? { label: due.title, value: due.left } : { label: '', value: words.nothingDue },
            { label: month.title, value: `RM${month.rm}.${month.sen}` },
          ],
        }
      }),
    })),
  }
}

const ACTIONS: Record<WidgetAction, { path: string; group: CostGroup | null }> = {
  fuel: { path: 'log/fuel', group: 'fuel' },
  toll: { path: 'log/toll', group: 'toll' },
  care: { path: 'log/care', group: 'care' },
  wash: { path: 'log/wash', group: 'wash' },
  odometer: { path: 'log/odometer', group: null },
  park: { path: 'park', group: null },
  scan: { path: 'scan', group: null },
  cover: { path: 'log/cover', group: 'cover' },
}

function actionOf(action: WidgetAction, { power }: Vehicle, words: WidgetWords) {
  const electric = power === 'ev'
  const { path, group } = ACTIONS[action]
  return {
    action,
    group,
    label: words.action(action, electric),
    path: electric && action === 'fuel' ? 'log/charge' : path,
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
    detail: more,
  }
}

function tankOf(
  vehicle: Vehicle,
  gauge: Gauge,
  { kmPerL }: VehicleSummary,
  show: WidgetPrefs['tank']['show'],
  words: WidgetWords,
): WidgetTank {
  const { label, fraction } = dialOf(vehicle, gauge, words)
  const battery = gauge.kind === 'battery'
  const range = formatKm(battery ? gauge.rangeKm : gauge.kind === 'range' ? gauge.km : 0)
  // The same tank the range was worked out from.
  const litres =
    gauge.kind === 'range' ? String(Math.round((gauge.fullKm / kmPerL.value) * gauge.value)) : ''
  const distance = show === 'distance'
  const amount = battery ? String(gauge.percent) : litres
  return {
    label,
    value: `~${distance ? range : amount}`,
    unit: distance ? 'km' : battery ? '%' : 'L',
    also: distance ? (battery ? `~${amount}%` : words.litres(`~${amount}`)) : words.aboutKm(range),
    fraction,
    low: fraction <= LOW,
  }
}

function odometerOn(
  vehicle: Vehicle,
  summary: VehicleSummary,
  show: WidgetPrefs['odometer']['show'],
  words: WidgetWords,
): WidgetOdometer {
  const month = show === 'month'
  const known = words.odometer(vehicle, summary)
  const km = Math.floor(month ? summary.month.km : summary.odo.km)
  const monthKm = formatKm(summary.month.km)
  return {
    label: words.odometerLabel(month),
    digits: known ? String(km).padStart(DRUMS, '0') : null,
    value: known ? (month ? `~${monthKm} km` : known) : '–',
    guess: month || !summary.odo.exact,
    line: !known
      ? null
      : month
        ? known
        : summary.month.km >= 1
          ? words.monthKm(summary.odo.exact ? monthKm : `~${monthKm}`)
          : null,
  }
}

function carOn(
  vehicle: Vehicle,
  summary: VehicleSummary,
  gauge: Gauge,
  show: WidgetPrefs['car']['show'],
  words: WidgetWords,
): WidgetFigure | null {
  if (show === 'none') return null
  if (show === 'gauge') {
    const { label, value, unit } = dialOf(vehicle, gauge, words)
    return { label, value, unit }
  }
  const { label, value, digits } = odometerOn(vehicle, summary, 'total', words)
  return { label, value: digits ? value.replace(/ km$/, '') : value, unit: digits ? 'km' : '' }
}

function pricesFor(
  vehicle: Vehicle,
  weeks: readonly PriceWeek[],
  today: DateString,
  chosen: WidgetPrefs['prices']['grade'],
  hasBudi: boolean,
  words: WidgetWords,
): WidgetPrices | null {
  const week = pricesOn(weeks, today)
  if (!week) return null
  const before = pricesOn(
    weeks.filter((w) => w.date < week.date),
    week.date,
  )
  const priceIn = (w: PriceWeek, grade: Grade) => litrePrice(w, grade, vehicle.region, hasBudi)
  const ends = nextPriceDate(startOfDate(week.date))
  const { title, unit } = words.prices
  return {
    title,
    unit,
    main: chosen === 'own' ? (vehicle.grade ?? '95') : chosen,
    rows: GRADES.map((grade) => {
      const { sen, marketSen } = priceIn(week, grade)
      const budi = marketSen !== null
      const was = before && priceIn(before, grade)
      // A price that only now has a quota did not fall, it is another price.
      const moved = was && (was.marketSen !== null) === budi ? sen - was.sen : 0
      return {
        grade,
        name: words.prices.grade(grade, budi),
        price: (sen / 100).toFixed(2),
        change: moved ? words.prices.sen(moved) : null,
        up: moved > 0,
      }
    }),
    note:
      today >= ends ? words.prices.newer : words.prices.until(dateOf(startOfDate(ends) - DAY_MS)),
  }
}

/** Whichever falls due first: a job, or the paper that keeps the vehicle on the road. */
function nextUp(
  vehicle: Vehicle,
  first: CareStatus | null,
  today: DateString,
  show: WidgetPrefs['next']['show'],
  words: WidgetWords,
): WidgetNext | null {
  const care = show === 'cover' ? null : first
  const { insurance_until: insurance, road_tax_until: tax } = vehicle
  const until = [insurance, tax].filter((d) => d !== null).sort()[0]
  const cover = until && show !== 'care' ? coverState(until, today) : null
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
    short: [2, 3].map((lines) => {
      const shown = groups.length > lines ? groups.slice(0, lines - 1) : groups
      const rest = groups.slice(shown.length)
      const more = {
        label: words.more(rest.length),
        value: formatAmount(rest.reduce((sum, g) => sum + g.sen, 0)),
      }
      return [
        ...shown.map((g) => ({
          label: words.group(g.group, vehicle.power === 'ev'),
          value: formatAmount(g.sen),
        })),
        ...(rest.length ? [more] : []),
      ]
    }),
    groups: groups.map(({ group, sen: spent }, i) => ({
      group,
      label: words.group(group, vehicle.power === 'ev'),
      amount: formatAmount(spent),
      ticks: ticks[i] as number,
    })),
  }
}
