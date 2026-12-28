import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type CareJob, dayCost, newId, type Reminder } from '../src/index.ts'
import { at, entry, G, V } from './helpers.ts'

const reminder = (
  item: string,
  every_km: number | null,
  every_months: number | null,
): Reminder => ({
  id: newId(),
  garage_id: G,
  vehicle_id: V,
  item,
  title: null,
  every_km,
  every_months,
  last_km: null,
  last_on: null,
  enabled: true,
  snoozed_until: null,
})
const jobs: CareJob[] = [
  { id: 'engine_oil', motorcycle: { km: 3_000, price: [3_000, 5_000] } },
  { id: 'battery', motorcycle: { months: 24, price: [9_000, 9_000] } },
]
const base = {
  km: 60,
  energySenPerKm: 5,
  kind: 'motorcycle' as const,
  reminders: [reminder('engine_oil', 3_000, 6), reminder('battery', null, 24)],
  jobs,
  coverSen: 16_200,
  entries: [],
  now: at('2026-12-28'),
}

test('a day is its fuel, its share of the parts, and its share of the year', () => {
  const day = dayCost(base)
  const of = (group: string) => day.parts.find((p) => p.group === group)?.sen
  assert.equal(of('fuel'), 300)
  // RM40 of oil over 3,000 km is 80 sen in 60 km. A battery is about 12 sen a day.
  assert.equal(of('care'), 92)
  assert.equal(of('cover'), 44)
  assert.equal(of('toll'), 0)
  assert.equal(day.totalSen, 436)
  assert.equal(day.asideSen, 92)
})

test('what somebody really paid beats the usual price', () => {
  const paid = entry('care', at('2026-12-01'), {
    items: [{ id: 'engine_oil', cost_sen: 9_000 }],
    by: 'workshop',
  })
  assert.equal(dayCost({ ...base, entries: [paid] }).asideSen, 192)
  // The newest price counts, whatever order the entries come in.
  const older = entry('care', at('2026-03-01'), {
    items: [{ id: 'engine_oil', cost_sen: 2_000 }],
    by: 'workshop',
  })
  assert.equal(dayCost({ ...base, entries: [older, paid] }).asideSen, 192)
})
