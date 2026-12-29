import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DAY_MS,
  type Entry,
  newId,
  quotaState,
  type Reminder,
  startOfDate,
  summarise,
  summariseAhead,
  type Vehicle,
  type WidgetWords,
  widgetMoments,
  widgetSnapshot,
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
  care: (s) => `${s.milestoneKm ?? s.reminder.item}`,
  careLeft: (s) => (s.daysLeft <= 0 ? 'now' : `${s.kmLeft ?? s.daysLeft}`),
  cover: (what) => what,
  coverLeft: (days) => (days < 0 ? 'expired' : `${days} days`),
  month: (month) => month,
  senPerKm: (sen) => `${sen} sen`,
  group: (group, electric) => (electric && group === 'fuel' ? 'charge' : group),
}
const person = { id: P, quota_ml: null, balance_ml: null, balance_at: null }

function snapshot(
  vehicle: Vehicle,
  entries: Entry[],
  reminders: Reminder[] = [],
  { quota = true, from = now } = {},
) {
  const moments = widgetMoments(from)
  const summaries = summariseAhead({ vehicle, entries, reminders, now: from }, moments)
  const days = summaries.map((summary, i) => {
    const moment = moments[i] as number
    const state = quotaState(person, entries, [{ from: '2025-09-30', litres: 300 }], moment)
    return { at: moment, summary, quota: quota ? state : null }
  })
  const made = widgetSnapshot({ current: vehicle.id, vehicles: [{ vehicle, days }] }, words)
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
  assert.deepEqual(widgetSnapshot({ current: null, vehicles: [] }, words).vehicles, [])
})
