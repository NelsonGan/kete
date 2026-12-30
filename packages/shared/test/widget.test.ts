import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DAY_MS,
  type Entry,
  formatKm,
  lockedWidgets,
  newId,
  type PriceWeek,
  quotaState,
  type Reminder,
  startOfDate,
  summarise,
  summariseAhead,
  type Vehicle,
  WIDGET_ACTIONS,
  type WidgetWords,
  widgetMoments,
  widgetPrefs,
  widgetSnapshot,
  widgetTurn,
} from '../src/index.ts'
import { at, entry, fill, G, myvi, P, V } from './helpers.ts'

const now = at('2026-12-28', 10)
const service: Reminder = {
  id: newId(),
  garage_id: G,
  vehicle_id: V,
  item: 'service',
  title: null,
  every_km: 10_000,
  every_months: 6,
  last_km: 50_118,
  last_on: '2026-07-14',
  enabled: true,
  snoozed_until: null,
}
const december = [
  fill('2026-12-02', 57_352, 30.15, { sen: 6_000 }),
  fill('2026-12-09', 57_741, 27.64, { sen: 5_500 }),
  fill('2026-12-23', 58_162, 31.16, { sen: 6_200 }),
  fill('2026-12-28', 58_630, 30.15, { sen: 6_000 }),
  entry(
    'wash',
    at('2026-12-19'),
    { type: 'hand', by: 'someone', extras: [] },
    { amount_sen: 1_800 },
  ),
]
const words: WidgetWords = {
  nothingDue: 'Nothing due',
  vehicle: (v) => v.name ?? v.plate,
  gauge: (kind, value) => ({ label: kind, line: `${kind} ${value}` }),
  resetsIn: (days) => `resets in ${days}`,
  aboutKm: (km) => `about ${km} km`,
  care: (s) => `${s.serviceKm ?? s.reminder.item}`,
  careLeft: (s) => (s.daysLeft <= 0 ? 'now' : `${s.kmLeft ?? s.daysLeft}`),
  cover: (what) => what,
  coverLeft: (days) => (days < 0 ? 'expired' : `${days} days`),
  month: (month) => month,
  senPerKm: (sen) => `${sen} sen`,
  more: (count) => `${count} more`,
  group: (group, electric) => (electric && group === 'fuel' ? 'charge' : group),
  odometer: (_, { odo, readings }) =>
    readings.length ? `${odo.exact ? '' : '~'}${formatKm(odo.km)} km` : null,
  odometerLabel: (month) => (month ? 'this month' : 'odometer'),
  monthKm: (km) => `${km} km this month`,
  litres: (litres) => `${litres} L`,
  prices: {
    title: 'prices',
    unit: 'RM a litre',
    grade: (grade, budi) => (budi ? `budi ${grade}` : grade),
    sen: (sen) => `${sen > 0 ? '+' : '-'}${Math.abs(sen)} sen`,
    until: (date) => `until ${date}`,
    newer: 'newer',
  },
  parked: {
    title: 'parked',
    none: 'not parked',
    save: 'save the spot',
    since: (at) => `since ${at}`,
    until: (at) => `until ${at}`,
    over: 'over',
  },
  action: (action, electric) => (electric && action === 'fuel' ? 'charge' : action),
}
const week = (date: string, ron97: number): PriceWeek => ({
  date,
  ron95: 260,
  ron95_budi: 199,
  ron97,
  diesel: 288,
  diesel_budi: 215,
  diesel_east: 215,
})
const weeks = [week('2026-12-24', 325), week('2026-12-17', 322)]
const person = { id: P, quota_ml: null, balance_ml: null, balance_at: null }

function snapshot(
  vehicle: Vehicle,
  entries: Entry[],
  reminders: Reminder[] = [],
  { quota = true, from = now, prefs = {} }: { quota?: boolean; from?: number; prefs?: object } = {},
) {
  const moments = widgetMoments(from)
  const summaries = summariseAhead({ vehicle, entries, reminders, now: from }, moments)
  const days = summaries.map((summary, i) => {
    const moment = moments[i] as number
    const state = quotaState(person, entries, [{ from: '2025-09-30', litres: 300 }], moment)
    return { at: moment, summary, quota: quota ? state : null }
  })
  const made = widgetSnapshot(
    {
      current: vehicle.id,
      vehicles: [{ vehicle, days }],
      prefs: widgetPrefs(prefs),
      prices: weeks,
      parked: null,
    },
    words,
  )
  const pages = made.vehicles[0]?.days ?? []
  const page = (i: number) => {
    const found = pages[i]
    assert.ok(found, `no page ${i}`)
    return found
  }
  return { made, pages, page }
}

test('a page for today and each of the next seven days, from Malaysian midnight', () => {
  // Half past midnight in Malaysia is still the day before in UTC.
  const { pages } = snapshot(myvi, [], [], { from: at('2026-12-28', 0, 30) })
  assert.equal(pages.length, 8)
  assert.deepEqual(
    pages.map((p) => p.from),
    pages.map((_, i) => startOfDate('2026-12-28') + i * DAY_MS),
  )
})

test('looking ahead starts from what the app says now', () => {
  const input = { vehicle: myvi, entries: december, reminders: [service], now }
  assert.deepEqual(summariseAhead(input, widgetMoments(now))[0], summarise(input))
})

test('the quota counts down, then is whole again on the first', () => {
  const { page } = snapshot(myvi, december)
  assert.deepEqual(page(0).dial, {
    label: 'quota',
    value: '~181',
    unit: 'L',
    fraction: 180.9 / 300,
    line: 'quota 181',
    longLine: 'quota 181, resets in 4',
    detail: 'resets in 4',
  })
  assert.equal(page(3).dial.longLine, 'quota 181, resets in 1')
  assert.equal(page(4).dial.value, '~300')
  assert.equal(page(4).dial.fraction, 1)
  assert.equal(page(4).dial.longLine, 'quota 300, resets in 31')
})

test('the range falls by a day of driving each day', () => {
  const { pages, page } = snapshot(myvi, december, [], { quota: false })
  assert.equal(page(0).dial.unit, 'km')
  assert.equal(page(0).dial.longLine, page(0).dial.line)
  const km = pages.map((p) => Number(p.dial.value.slice(1)))
  assert.ok(
    km.every((value, i) => i === 0 || value < (km[i - 1] as number)),
    String(km),
  )
})

test('the most pressing thing is next, whether a job or a paper', () => {
  const later = snapshot(myvi, december, [service])
  assert.equal(later.page(0).next?.kind, 'care')
  assert.equal(later.page(0).next?.title, '60000')
  assert.ok(Number(later.page(1).next?.left) < Number(later.page(0).next?.left))

  const expiring = { ...myvi, insurance_until: '2026-12-31', road_tax_until: '2027-03-08' }
  const { page } = snapshot(expiring, december, [service])
  assert.deepEqual(page(0).next, {
    kind: 'cover',
    title: 'insurance',
    left: '3 days',
    tone: 'soon',
    ticks: 21,
    total: 22,
  })
  assert.equal(page(3).next?.left, '0 days')
  assert.equal(page(3).next?.ticks, 21)
  assert.deepEqual(
    [page(4).next?.tone, page(4).next?.left, page(4).next?.ticks],
    ['late', 'expired', 22],
  )

  assert.equal(snapshot(myvi, december).page(0).next?.title, 'both')
  const bare = { ...myvi, insurance_until: null, road_tax_until: null }
  assert.equal(snapshot(bare, december).page(0).next, null)
})

test('the month adds up, and a new one starts from nothing', () => {
  const { page } = snapshot(myvi, december)
  const { month } = page(0)
  assert.deepEqual([month.title, month.rm, month.sen], ['2026-12', '255', '00'])
  assert.deepEqual(
    month.groups.map((g) => [g.label, g.ticks]),
    [
      ['fuel', 56],
      ['wash', 4],
    ],
  )
  assert.match(month.perKm ?? '', /^\d+\.\d sen$/)
  assert.deepEqual(
    [page(4).month.title, page(4).month.rm, page(4).month.groups.length, page(4).month.perKm],
    ['2027-01', '0', 0, null],
  )
})

test('an EV shows its battery and what is left in it', () => {
  const ev: Vehicle = { ...myvi, power: 'ev', tank_ml: null, battery_wh: 60_000, grade: null }
  const { page } = snapshot(ev, [])
  assert.deepEqual([page(0).dial.value, page(0).dial.unit], ['~100', '%'])
  assert.equal(page(0).dial.longLine, 'battery 100, about 372 km')
})

test('no vehicle is an empty snapshot, not a broken one', () => {
  const none = { current: null, vehicles: [], prefs: widgetPrefs(null), prices: [], parked: null }
  assert.deepEqual(widgetSnapshot(none, words).vehicles, [])
})

test('the tank says the same thing in kilometres and in litres', () => {
  const far = snapshot(myvi, december).page(0).tank
  const deep = snapshot(myvi, december, [], { prefs: { tank: { show: 'amount' } } }).page(0).tank
  assert.deepEqual([far.unit, deep.unit], ['km', 'L'])
  assert.equal(far.also, `${deep.value} L`)
  assert.equal(deep.also, `about ${far.value.slice(1)} km`)
  assert.equal(far.fraction, deep.fraction)
  // A quota is not a tank: this is the car's own, whatever its driver has left on it.
  assert.notEqual(far.fraction, 180.9 / 300)
  const litres = Number(deep.value.slice(1))
  assert.equal(litres, Math.round(((myvi.tank_ml ?? 0) / 1000) * deep.fraction))
})

test('an EV drains by its battery, and charges where another car fills', () => {
  const ev: Vehicle = { ...myvi, power: 'ev', tank_ml: null, battery_wh: 60_000, grade: null }
  const { made, page } = snapshot(ev, [], [], { prefs: { tank: { show: 'amount' } } })
  assert.deepEqual(page(0).tank, {
    label: 'battery',
    value: '~100',
    unit: '%',
    also: 'about 372 km',
    fraction: 1,
    low: false,
  })
  assert.deepEqual(made.vehicles[0]?.actions[0], {
    action: 'fuel',
    label: 'charge',
    group: 'fuel',
    path: 'log/charge',
  })
})

test('the odometer has six drums, and none before anybody has said', () => {
  const { page } = snapshot(myvi, december)
  const today = page(0).odometer
  assert.match(today.digits ?? '', /^058\d{3}$/)
  assert.match(today.line ?? '', /^[\d,]+ km this month$/)
  // A distance counted up to a guess is one too.
  assert.match(page(3).odometer.line ?? '~', /^~/)
  assert.equal(page(3).odometer.guess, true)
  assert.ok(Number(page(3).odometer.digits) > Number(today.digits))
  const month = snapshot(myvi, december, [], { prefs: { odometer: { show: 'month' } } }).page(0)
  assert.equal(month.odometer.label, 'this month')
  assert.equal(Number(month.odometer.digits), Math.floor(Number(month.odometer.digits)))
  assert.equal(month.odometer.line, today.value)
})

test('pump prices say what moved, and stop standing by a week that has ended', () => {
  // Monday 28 December. New prices apply from Thursday the 31st.
  const { page } = snapshot(myvi, december)
  const prices = page(0).prices
  assert.equal(prices?.main, '95')
  assert.deepEqual(
    prices?.rows.map((r) => [r.name, r.price, r.change, r.up]),
    [
      ['budi 95', '1.99', null, false],
      ['97', '3.25', '+3 sen', true],
      ['budi diesel', '2.15', null, false],
    ],
  )
  assert.equal(prices?.note, 'until 2026-12-30')
  assert.equal(page(2).prices?.note, 'until 2026-12-30')
  assert.equal(page(3).prices?.note, 'newer')
  const chosen = snapshot(myvi, december, [], { prefs: { prices: { grade: '97' } } })
  assert.equal(chosen.page(0).prices?.main, '97')
  // A driver with no quota pays the market price, so that is the one shown.
  const own = snapshot(myvi, december, [], { quota: false }).page(0).prices?.rows[0]
  assert.deepEqual([own?.name, own?.price], ['95', '2.60'])
})

test('next up can be told to look at only one of the two', () => {
  const expiring = { ...myvi, insurance_until: '2026-12-31', road_tax_until: '2027-03-08' }
  const show = (what: string) =>
    snapshot(expiring, december, [service], { prefs: { next: { show: what } } }).page(0).next?.kind
  assert.deepEqual([show('first'), show('care'), show('cover')], ['cover', 'care', 'cover'])
})

test('the car shows the dial, the odometer or nothing beside it', () => {
  const show = (what: string) =>
    snapshot(myvi, december, [], { prefs: { car: { show: what } } }).page(0).car
  assert.deepEqual(show('gauge'), { label: 'quota', value: '~181', unit: 'L' })
  assert.equal(show('odometer')?.unit, 'km')
  assert.doesNotMatch(show('odometer')?.value ?? 'km', /km/)
  assert.equal(show('none'), null)
  // Told to look at the tank, the dial is the tank on both.
  const both = snapshot(myvi, december, [], { prefs: { dial: { show: 'range' } } }).page(0)
  assert.equal(both.car?.value, both.dial.value)
  assert.equal(both.car?.unit, 'km')
})

test('a short receipt still adds up', () => {
  const more = [
    ...december,
    entry('toll', at('2026-12-20'), { from: null, to: null } as never, { amount_sen: 700 }),
    entry('other', at('2026-12-21'), { type: 'other', label: 'Mat' } as never, { amount_sen: 300 }),
  ]
  const { month } = snapshot(myvi, more).page(0)
  assert.equal(month.groups.length, 4)
  for (const [i, lines] of [2, 3].entries()) {
    const rows = month.short[i] ?? []
    assert.equal(rows.length, lines)
    const sum = rows.reduce((all, r) => all + Number(r.value), 0)
    assert.equal(sum.toFixed(2), `${month.rm}.${month.sen}`)
  }
  assert.equal(month.short[1]?.[2]?.label, '2 more')
})

test('the largest size says how far, what is due and the month', () => {
  const { facts } = snapshot(myvi, december, [service], {
    prefs: { next: { show: 'cover' } },
  }).page(0)
  assert.deepEqual(
    facts.map((f) => f.label),
    ['odometer', '60000', '2026-12'],
  )
})

test('two widgets are free', () => {
  assert.deepEqual(lockedWidgets(true), [])
  const locked = lockedWidgets(false)
  assert.equal(locked.length, 7)
  assert.ok(!locked.includes('dial') && !locked.includes('next') && locked.includes('month'))
})

test('kept choices survive, and anything else goes back to how it came', () => {
  const plain = widgetPrefs(undefined)
  assert.deepEqual(widgetPrefs(JSON.parse(JSON.stringify(plain))), plain)
  const odd = widgetPrefs({
    dial: { ground: 'plaid', vehicle: 7, show: 'range' },
    car: { turn: 'left', ground: 'laut' },
    log: { actions: ['scan', 'fly', 'fuel'] },
    month: null,
  })
  assert.deepEqual(odd.dial, { ground: 'vehicle', vehicle: null, show: 'range' })
  assert.deepEqual([odd.car.turn, odd.car.ground], [plain.car.turn, 'laut'])
  assert.deepEqual(odd.log.actions, WIDGET_ACTIONS.slice(0, 4))
  assert.deepEqual(odd.month, plain.month)
})

test('a car turned past a full circle is back where it was', () => {
  assert.deepEqual(
    [0, 42, 180, 190, 361, -200, 725].map(widgetTurn),
    [0, 40, -180, -170, 0, 160, 5],
  )
})
