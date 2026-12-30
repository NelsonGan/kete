import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  type CareContext,
  careList,
  careStatus,
  firstCare,
  missingCare,
  newId,
  type Reminder,
  rememberedAs,
  remindersOf,
  servicedKm,
  visitKm,
} from '../src/index.ts'
import { at, entry, fill, G, myvi, V } from './helpers.ts'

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

test('a service done at 50,118 km is due 10,000 km later, and called the 60,000 km one', () => {
  const status = careStatus(reminder({}), myvi, [july], context())
  assert.equal(status.serviceKm, 60_000)
  assert.equal(status.dueKm, 60_118)
  assert.equal(status.kmLeft, 1_488)
  assert.equal(status.dueOn, '2027-01-14')
  assert.equal(status.daysLeft, 17)
  assert.equal(status.urgency, 'soon')
})

test('a service logged as one thing also counts as the oil change a motorcycle watches', () => {
  const serviced = entry(
    'care',
    at('2026-07-14'),
    { items: [{ id: 'service' }], by: 'workshop' },
    { odo_km: 50_118, odo_source: 'typed' },
  )
  const oil = reminder({ item: 'engine_oil', every_km: 3_000 })
  assert.equal(careStatus(oil, myvi, [serviced], context()).last.entryId, serviced.id)
  const tyres = reminder({ item: 'tyres', every_km: 40_000 })
  assert.equal(careStatus(tyres, myvi, [serviced], context()).last.entryId, null)
})

test('whichever comes first decides', () => {
  const byDistance = careStatus(reminder({}), myvi, [july], context({ dailyKm: 200 }))
  assert.equal(byDistance.daysLeft, 8)
  assert.equal(byDistance.expectedOn, '2027-01-05')
})

test('a service early or late counts its full distance from where it was done', () => {
  for (const [done, due, visit] of [
    [22_000, 32_000, 30_000],
    [28_500, 38_500, 40_000],
    [4_000, 14_000, 10_000],
  ] as const) {
    const service = { ...july, odo_km: done }
    const status = careStatus(reminder({}), myvi, [service], context({ kmNow: done + 100 }))
    assert.deepEqual([status.dueKm, status.kmLeft, status.milestoneKm], [due, 9_900, visit])
  }
})

test('a service is named by where it falls due, to a round number', () => {
  for (const [every, done, name] of [
    [10_000, 22_000, 32_000],
    [10_000, 50_118, 60_000],
    [7_500, 30_000, 37_500],
    [7_500, 37_612, 45_000],
    [7_500, 9_000, 16_500],
  ] as const) {
    const service = { ...july, odo_km: done }
    const status = careStatus(reminder({ every_km: every }), myvi, [service], context())
    assert.equal(status.serviceKm, name)
  }
})

test('the check at 1,000 km does not move the first full service', () => {
  for (const [every, done, due] of [
    [10_000, 1_000, 10_000],
    [10_000, 1_240, 10_000],
    [5_000, 1_000, 5_000],
    [10_000, 5_000, 15_000],
  ] as const) {
    const check = { ...july, odo_km: done }
    const status = careStatus(reminder({ every_km: every }), myvi, [check], context())
    assert.equal(status.dueKm, due)
  }
})

test('a service done keeps the name its reminder had', () => {
  const done = (odo_km: number | null, service_km?: number, guess = false) =>
    servicedKm({
      odo_km,
      odo_source: odo_km === null ? null : guess ? 'guess' : 'typed',
      detail: { items: [{ id: 'service' }], by: 'workshop', service_km },
    })
  assert.equal(done(22_000, 20_000), 22_000)
  assert.equal(done(50_118, 50_000), 50_000)
  assert.equal(done(37_500, 37_500), 37_500)
  assert.equal(done(16_500, 15_000), 16_500)
  assert.equal(done(1_040, visitKm(1_040, 10_000)), 1_000)
  // Nobody read the odometer, so only the visit is known.
  assert.equal(done(22_000, 20_000, true), 20_000)
  assert.equal(done(null, 20_000), 20_000)
  assert.equal(done(22_000), null)
})

test('a service is priced as the nearest visit on the list, or as an early check', () => {
  assert.equal(visitKm(22_000, 10_000), 20_000)
  assert.equal(visitKm(1_040, 10_000), 1_000)
  assert.equal(visitKm(4_000, 10_000), 4_000)
  assert.equal(visitKm(300, 10_000), 0)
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

test('a real reading replaces the guessed start for service and other jobs', () => {
  const car = { ...myvi, start_km: 0, start_at: at('2026-12-18') }
  const entries = [fill('2026-12-28', 40_200, 30), fill('2026-12-19', 45_000, 30, { guess: true })]
  const now = context({ kmNow: 40_200 })
  for (const year of [2023, null]) {
    const vehicle = { ...car, year }
    assert.equal(careStatus(reminder({}), vehicle, entries, now).dueKm, 40_000)
    assert.equal(careStatus(reminder({ item: 'tyres' }), vehicle, entries, now).last.km, 39_700)
  }
})

const car = { ...myvi, body: 'hatch' as const }
const ev = { ...car, power: 'ev' as const }
const items = (list: readonly { item: string }[]) => list.map((x) => x.item).sort()

test('a petrol car corrected to an EV gains its jobs, and hides the others without losing them', () => {
  const before = firstCare(car, null, [])
  const after = firstCare(ev, null, [])
  const all = before.map((w) => reminder({ ...w }))
  const add = missingCare(all, before, after)
  assert.deepEqual(items(add), ['tyre_rotation'])
  const told = [
    ...all.map((r) => (r.item === 'service' ? { ...r, last_on: '2026-07-14' } : r)),
    ...add.map((w) => reminder({ ...w })),
  ]
  assert.deepEqual(items(remindersOf(ev, told)), items(after))
  // Corrected back, what somebody said about the service is still there.
  const back = remindersOf(car, told)
  assert.equal(back.find((r) => r.item === 'service')?.last_on, '2026-07-14')
})

test('a chain motorcycle corrected to a scooter is not told to lube a chain', () => {
  const chain = { ...myvi, kind: 'motorcycle' as const, body: 'kapcai' as const }
  const scooter = { ...chain, body: 'scooter' as const }
  const before = firstCare(chain, null, [])
  const after = firstCare(scooter, null, [])
  const all = before.map((w) => reminder({ ...w }))
  const add = missingCare(all, before, after)
  const now = [...all, ...add.map((w) => reminder({ ...w }))]
  assert.deepEqual(items(remindersOf(scooter, now)), items(after))
  const electric = { ...scooter, power: 'ev' as const }
  assert.deepEqual(items(remindersOf(electric, now)), items(firstCare(electric, null, [])))
})

test('two phones that added the same job show it once, and agree on which', () => {
  const one = { ...reminder({ item: 'tyre_rotation' }), id: newId(1_000) }
  const two = { ...reminder({ item: 'tyre_rotation' }), id: newId(2_000) }
  assert.deepEqual(remindersOf(ev, [two, one]), [one])
  assert.deepEqual(remindersOf(ev, [one, two]), [one])
  const off = { ...one, enabled: false }
  assert.deepEqual(remindersOf(ev, [two, off]), [off])
  const own = [1, 2].map(() => reminder({ item: 'other', title: 'Dashcam' }))
  assert.equal(remindersOf(ev, own).length, 2)
})

test('a job remembered by its date is placed on the odometer only when that is known', () => {
  const now = { dailyKm: 50, today: '2026-12-28' }
  assert.deepEqual(rememberedAs('2026-12-08', { ...now, kmNow: 58_000 }), {
    last_on: '2026-12-08',
    last_km: 57_000,
  })
  assert.equal(rememberedAs('2020-01-01', { ...now, kmNow: 58_000 }).last_km, 0)
  assert.equal(rememberedAs(null, { ...now, kmNow: 58_000 }).last_km, null)
  // Then the date alone says when it is due, not an odometer nobody has read.
  const status = careStatus(
    reminder(rememberedAs('2026-12-08', { ...now, kmNow: null })),
    { ...myvi, start_km: 0 },
    [],
    context(),
  )
  assert.equal(status.dueKm, null)
  assert.equal(status.dueOn, '2027-06-08')
})

test('a service remembered without an odometer counts distance once there is a reading', () => {
  const car = { ...myvi, start_km: 0, start_at: at('2026-12-28') }
  const readings = [
    { at: at('2027-02-01'), km: 64_000 },
    { at: at('2027-04-08'), km: 72_000 },
  ]
  const status = careStatus(
    reminder({ last_on: '2026-12-01', last_km: null }),
    car,
    [],
    context({ readings, kmNow: 72_000, dailyKm: 120, today: '2027-04-08' }),
  )
  assert.equal(status.last.on, '2026-12-01')
  assert.ok(Math.abs((status.last.km ?? 0) - 56_500) < 200)
  assert.equal(status.urgency, 'overdue')
})
