import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  type CareContext,
  careList,
  careStatus,
  firstCare,
  newId,
  type Reminder,
} from '../src/index.ts'
import { at, entry, G, myvi, V } from './helpers.ts'

const reminder = (extra: Partial<Reminder>): Reminder => ({
  id: newId(),
  garage_id: G,
  vehicle_id: V,
  item: 'service',
  title: null,
  every_km: 10_000,
  every_months: 6,
  last_km: null,
  last_on: null,
  enabled: true,
  snoozed_until: null,
  ...extra,
})
const context = (extra: Partial<CareContext> = {}): CareContext => ({
  kmNow: 58_630,
  dailyKm: 50,
  today: '2026-12-28',
  odometerAtEntry: (e) => e.odo_km ?? 0,
  ...extra,
})
const july = entry(
  'care',
  at('2026-07-14'),
  { items: [{ id: 'engine_oil' }, { id: 'oil_filter' }], by: 'workshop', service_km: 50_000 },
  { odo_km: 50_118, odo_source: 'typed', amount_sen: 24_086 },
)

test('the 50,000 km service done at 50,118 is followed by the 60,000 km one', () => {
  const status = careStatus(reminder({}), myvi, [july], context())
  assert.equal(status.milestoneKm, 60_000)
  assert.equal(status.kmLeft, 1_370)
  assert.equal(status.dueOn, '2027-01-14')
  assert.equal(status.daysLeft, 17)
  assert.equal(status.urgency, 'soon')
})

test('whichever comes first decides', () => {
  const byDistance = careStatus(reminder({}), myvi, [july], context({ dailyKm: 200 }))
  assert.equal(byDistance.daysLeft, 7)
  assert.equal(byDistance.expectedOn, '2027-01-04')
})

test('a service early or late still moves to the next round number', () => {
  const late = { ...july, odo_km: 53_000 }
  const status = careStatus(reminder({}), myvi, [late], context({ kmNow: 53_100 }))
  assert.equal(status.milestoneKm, 60_000)
})

test('never told when it was last done: counted from when the vehicle was added', () => {
  const status = careStatus(
    reminder({ item: 'battery', every_km: null, every_months: 24 }),
    myvi,
    [],
    context(),
  )
  assert.equal(status.last.on, '2026-07-01')
  assert.equal(status.urgency, 'later')
})

test('a car that joins at 38,200 km has its 40,000 km service next', () => {
  const joined = { ...myvi, start_km: 38_200 }
  const status = careStatus(reminder({}), joined, [], context({ kmNow: 38_200 }))
  assert.deepEqual([status.milestoneKm, status.kmLeft], [40_000, 1_800])
  // The odometer was left out: its age says about 45,000.
  const unsaid = { ...myvi, start_km: 0, start_at: at('2026-12-28') }
  const guessed = careStatus(reminder({}), unsaid, [], context({ kmNow: 45_000 }))
  assert.deepEqual([guessed.milestoneKm, guessed.kmLeft], [50_000, 5_000])
})

test('a date the driver typed is used until something newer is logged', () => {
  const typed = reminder({
    item: 'tyres',
    every_km: 40_000,
    every_months: null,
    last_km: 50_000,
    last_on: '2026-07-02',
  })
  assert.equal(careStatus(typed, myvi, [], context()).kmLeft, 31_370)
  const fitted = entry(
    'care',
    at('2026-12-01'),
    { items: [{ id: 'tyres' }], by: 'workshop' },
    { odo_km: 57_000 },
  )
  assert.equal(careStatus(typed, myvi, [fitted], context()).kmLeft, 38_370)
})

test('a chain is due in days, not weeks', () => {
  const kapcai = { ...myvi, kind: 'motorcycle' as const, start_km: 11_000 }
  const chain = reminder({
    item: 'chain_lube',
    every_km: 1_000,
    every_months: null,
    last_km: 11_460,
    last_on: '2026-12-11',
  })
  const status = careStatus(chain, kapcai, [], context({ kmNow: 12_480, dailyKm: 62 }))
  assert.equal(status.kmLeft, -20)
  assert.equal(status.urgency, 'overdue')
  assert.equal(status.milestoneKm, null)
})

test('the most pressing job comes first and switched-off ones are gone', () => {
  const list = careList(
    [
      reminder({ item: 'battery', every_km: null, every_months: 24 }),
      reminder({}),
      reminder({ item: 'wipers', every_months: 1, every_km: null, enabled: false }),
    ],
    myvi,
    [july],
    context(),
  )
  assert.deepEqual(
    list.map((s) => s.reminder.item),
    ['service', 'battery'],
  )
})

test('an electric motorcycle is never reminded of oil it does not have', () => {
  const jobs = [
    { id: 'engine_oil', motorcycle: { km: 6_000, months: 6 } },
    { id: 'tyre_rear', motorcycle: { km: 12_000, months: null } },
  ]
  const items = (power: 'ev' | 'petrol', body: 'scooter' | 'kapcai') =>
    firstCare({ kind: 'motorcycle', power, body }, null, jobs).map((x) => x.item)
  assert.deepEqual(items('ev', 'scooter'), ['brake_pads_front', 'tyre_rear', 'battery'])
  assert.ok(items('petrol', 'scooter').includes('cvt_belt'))
  assert.ok(items('petrol', 'kapcai').includes('chain_lube'))
  const oil = firstCare({ kind: 'motorcycle', power: 'petrol', body: 'kapcai' }, null, jobs)[1]
  assert.deepEqual(oil, { item: 'engine_oil', every_km: 3_000, every_months: 6 })
})
