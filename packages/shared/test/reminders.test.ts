import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  type CareStatus,
  careStatus,
  newId,
  type Planned,
  planReminders,
  type Reminder,
  type ReminderInput,
} from '../src/index.ts'
import { at, G, myvi, P, V } from './helpers.ts'

const TODAY = '2026-12-28'
const care = (
  km: number | null,
  months: number | null,
  last: string,
  extra: Partial<Reminder> = {},
): CareStatus =>
  careStatus(
    {
      id: newId(),
      garage_id: G,
      vehicle_id: V,
      item: 'tyres',
      title: null,
      every_km: km,
      every_months: months,
      last_km: 58_000,
      last_on: last,
      enabled: true,
      snoozed_until: null,
      ...extra,
    },
    myvi,
    [],
    { kmNow: 58_630, dailyKm: 50, today: TODAY, odometerAtEntry: () => 0 },
  )
const all = { care: true, cover: true, quota: true, odometer: true }
const plan = (input: Partial<ReminderInput>): Planned[] =>
  planReminders({ now: at(TODAY), vehicles: [], quotas: [], spent: false, choices: all, ...input })
const vehicle = (extra: object = {}) => ({
  vehicle: { id: V, insurance_until: null, road_tax_until: null, ...extra },
  care: [] as CareStatus[],
  readingAge: 0,
})

test('road tax and insurance on one day are one errand, said when it opens and before it is late', () => {
  const dates = plan({
    vehicles: [vehicle({ insurance_until: '2027-03-08', road_tax_until: '2027-03-08' })],
    choices: { ...all, odometer: false },
  })
  assert.deepEqual(
    dates.map((d) => [d.kind, d.date]),
    [
      ['cover_renew', '2027-01-08'],
      ['cover_soon', '2027-02-22'],
      ['cover_soon', '2027-03-05'],
      ['cover_soon', '2027-03-08'],
    ],
  )
})

test('never two on one day, and the pressing one keeps its day', () => {
  const due = care(null, 6, '2026-07-05')
  const out = plan({
    vehicles: [
      { ...vehicle({ insurance_until: '2027-01-05' }), care: [due, care(null, 6, '2026-07-05')] },
    ],
  })
  assert.equal(new Set(out.map((p) => p.date)).size, out.length)
  assert.equal(out.find((p) => p.date === '2027-01-05')?.kind, 'cover_soon')
})

test('something overdue is said once and then left alone', () => {
  const out = plan({ vehicles: [{ ...vehicle(), care: [care(null, 6, '2026-01-05')] }] }).filter(
    (p) => p.kind === 'care',
  )
  assert.equal(out.length, 1)
  assert.equal(out[0]?.date, TODAY)
})

test('after ten in the morning the first one is tomorrow, always at ten', () => {
  const out = plan({
    now: at(TODAY, 15),
    vehicles: [{ ...vehicle(), care: [care(null, 6, '2026-01-05')] }],
  })
  assert.equal(out[0]?.at, at('2026-12-29', 10, 0))
})

test('snoozed beyond the scheduling horizon, switched off and a quota nobody ran low on say nothing', () => {
  const snoozed = care(null, 6, '2026-01-05', { snoozed_until: '2028-03-01' })
  assert.deepEqual(
    plan({
      vehicles: [{ ...vehicle(), care: [snoozed] }],
      quotas: [{ personId: P, quotaMl: 300_000, resetsOn: '2027-01-01', low: false }],
      choices: { ...all, odometer: false },
    }),
    [],
  )
  assert.deepEqual(
    plan({
      vehicles: [vehicle({ insurance_until: '2027-03-08' })],
      choices: { care: false, cover: false, quota: false, odometer: false },
    }),
    [],
  )
})

test('the first of the month sums up the last one, and carries the new quota', () => {
  const quotas = [{ personId: P, quotaMl: 300_000, resetsOn: '2027-01-01', low: true }]
  const only = { care: false, cover: false, quota: true, odometer: false }
  assert.deepEqual(
    plan({ quotas, spent: true, choices: only }).map((p) => [
      p.date,
      p.kind,
      'quotaMl' in p && p.quotaMl,
    ]),
    [['2027-01-01', 'recap', 300_000]],
  )
  assert.deepEqual(
    plan({ quotas, choices: only }).map((p) => p.kind),
    ['quota'],
  )
})

test('an overdue service comes back once on the morning the snooze ends', () => {
  const job = care(null, 6, '2026-06-25', { snoozed_until: '2027-01-02' })
  const out = plan({ vehicles: [{ ...vehicle(), care: [job] }] }).filter((p) => p.kind === 'care')
  assert.deepEqual(
    out.map((p) => [p.at, p.dueIn]),
    [[at('2027-01-02', 10, 0), -8]],
  )
})
