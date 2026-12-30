import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  distanceBetween,
  gaugeOf,
  newId,
  odometerAt,
  parseSpoken,
  quotaState,
  type Reminder,
  summarise,
  trustedReadings,
  type Vehicle,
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
  fill('2026-12-17', 57_804, 29.15, { sen: 5_800, full: false }),
  fill('2026-12-23', 58_162, 31.16, { sen: 6_200 }),
  fill('2026-12-28', 58_630, 30.15, { sen: 6_000 }),
  entry(
    'wash',
    at('2026-12-19'),
    { type: 'hand', by: 'someone', extras: [] },
    { amount_sen: 1_800 },
  ),
]

test('one summary says what the dash says', () => {
  const summary = summarise({ vehicle: myvi, entries: december, reminders: [service], now })
  assert.equal(summary.odo.km, 58_630)
  assert.equal(summary.kmPerL.from, 'measured')
  assert.equal(summary.care[0]?.milestoneKm, 60_000)
  assert.equal(summary.month.costs.totalSen, 31_300)
  assert.ok(summary.month.km > 1_200 && summary.month.km < 1_500, String(summary.month.km))
  const quota = quotaState(
    { id: P, quota_ml: null, balance_ml: null, balance_at: null },
    december,
    [{ from: '2025-09-30', litres: 300 }],
    now,
  )
  const gauge = gaugeOf(myvi, summary, quota)
  assert.ok(gauge.kind === 'quota' && Math.round(gauge.leftMl / 1000) === 152)
  assert.equal(gaugeOf(myvi, summary, null).kind, 'range')
})

test('a brand new vehicle has something to say, and says how sure it is', () => {
  const fresh = { ...myvi, start_at: now, start_km: 58_162 }
  const summary = summarise({
    vehicle: fresh,
    entries: [],
    reminders: [],
    now,
    claimed: { kmPerL: 21.1 },
  })
  assert.deepEqual(
    [summary.kmPerL.from, Math.round(summary.kmPerL.value * 10) / 10],
    ['claimed', 16.9],
  )
  assert.equal(summary.month.senPerKm, null)
  assert.equal(summary.level, null)
  assert.equal(
    summarise({ vehicle: fresh, entries: [], reminders: [], now }).kmPerL.from,
    'typical',
  )
})

test('an EV shows its battery, a motorcycle its range', () => {
  const ev: Vehicle = {
    ...myvi,
    power: 'ev',
    battery_wh: 40_160,
    tank_ml: null,
    grade: null,
    start_km: 14_689,
  }
  const empty = summarise({
    vehicle: ev,
    entries: [],
    reminders: [],
    now,
    claimed: { rangeKm: 325 },
  })
  const start = gaugeOf(ev, empty, null)
  assert.ok(start.kind === 'battery' && start.percent === 100 && start.since === null)

  const kapcai: Vehicle = {
    ...myvi,
    kind: 'motorcycle',
    body: 'kapcai',
    tank_ml: 4_500,
    start_km: 12_000,
    start_at: at('2026-12-01'),
  }
  const rides = [
    fill('2026-12-20', 12_300, 4.4),
    fill('2026-12-24', 12_480, 4.3),
    fill('2026-12-26', 12_560, 1.9),
  ]
  const range = gaugeOf(
    kapcai,
    summarise({ vehicle: kapcai, entries: rides, reminders: [], now }),
    null,
  )
  assert.ok(range.kind === 'range' && range.known && range.km > 60 && range.km < range.fullKm)
})

test('receipts from before the vehicle was added still have a distance', () => {
  const car = { ...myvi, start_km: 50_000, start_at: at('2026-12-28') }
  const entries = [fill('2026-11-10', 47_500, 30), fill('2026-12-01', 48_800, 30)]
  const readings = trustedReadings(car, entries)
  const km = distanceBetween(car, readings, at('2026-11-10'), at('2026-12-28'))
  assert.equal(km, 2_500)
})

test('an odometer left out is guessed from the age, until there is a real reading', () => {
  const car = { ...myvi, year: 2023, start_km: 0, start_at: at('2026-12-28') }
  assert.deepEqual(trustedReadings(car, []), [{ at: car.start_at, km: 45_000 }])
  const real = trustedReadings(car, [fill('2027-01-10', 38_900, 30)])
  assert.deepEqual(
    real.map((r) => r.km),
    [38_900],
  )
  const fresh = { ...car, year: 2026 }
  assert.equal(trustedReadings(fresh, [])[0]?.km, 0)
})

test('what people say at a pump', () => {
  const said = (text: string) => {
    const result = parseSpoken(text)
    assert.ok(result, text)
    return result
  }
  const first = said('full tank, RM60')
  assert.deepEqual([first.kind, first.amount_sen, first.full], ['fuel', 6_000, true])
  const second = said('isi penuh 60 ringgit kat Shell Bangsar semalam')
  assert.deepEqual(
    [second.kind, second.amount_sen, second.full, second.merchant, second.days_ago],
    ['fuel', 6_000, true, 'Shell Bangsar', 1],
  )
  const third = said('RON97 rm 80 21.6 litres 58,630 km')
  assert.deepEqual(
    [third.grade, third.amount_sen, third.litres_ml, third.odometer_km],
    ['97', 8_000, 21_600, 58_630],
  )
  assert.deepEqual(
    [said('snow wash 25').kind, said('snow wash 25').wash_type, said('snow wash 25').amount_sen],
    ['wash', 'snow', 2_500],
  )
  assert.equal(said('cuci kereta 15 ringgit').wash_type, 'hand')
  assert.deepEqual([said('toll 2.10').kind, said('toll 2.10').amount_sen], ['toll', 210])
  assert.deepEqual(said('tukar minyak hitam dan penapis minyak rm180').items, [
    'engine_oil',
    'oil_filter',
  ])
  assert.deepEqual(
    [said('charged 23.3 kwh for rm37.28').kind, said('charged 23.3 kwh for rm37.28').energy_wh],
    ['charge', 23_300],
  )
  assert.deepEqual(said('service RM280').items, ['service'])
  assert.deepEqual(said('servis kereta rm280').items, ['service'])
  assert.deepEqual(said('aircond service rm120').items, ['aircon'])
  assert.deepEqual(said('workshop rm50').items, [])
  assert.equal(said('odometer 58630 km').kind, 'odometer')
  assert.equal(said('parking 3 ringgit').kind, 'parking')
  assert.equal(parseSpoken('good morning'), null)
})

test('Chinese is understood without a space to find a word by', () => {
  const said = (text: string) => {
    const x = parseSpoken(text)
    assert.ok(x, text)
    return [x.kind, x.amount_sen, x.full, x.days_ago]
  }
  assert.deepEqual(said('打满油60块'), ['fuel', 6_000, true, 0])
  assert.deepEqual(said('昨天在Shell打油六十块'), ['fuel', 6_000, null, 1])
  assert.deepEqual(said('三天前洗车25令吉'), ['wash', 2_500, null, 3])
  assert.deepEqual(said('过路费七块'), ['toll', 700, null, 0])
  const litres = parseSpoken('RON97 打油一百二十五块 32.5公升 五万八千六百公里')
  assert.deepEqual(
    [litres?.grade, litres?.amount_sen, litres?.litres_ml, litres?.odometer_km],
    ['97', 12_500, 32_500, 58_600],
  )
  const care = parseSpoken('换黑油和轮胎 350令吉')
  assert.deepEqual([care?.kind, care?.items], ['care', ['engine_oil', 'tyres']])
  assert.deepEqual(parseSpoken('保养280块')?.items, ['service'])
  assert.deepEqual(parseSpoken('修车280块')?.items, [])
  assert.equal(parseSpoken('昨天在Petronas打油60块')?.merchant, 'Petronas')
  assert.equal(parseSpoken('你好'), null)
})

test('an odometer nobody has read says it is an estimate, from the first day', () => {
  const later = myvi.start_at + 3_600_000
  const guessed = { ...myvi, start_km: 0 }
  assert.equal(odometerAt(guessed, trustedReadings(guessed, []), later).exact, false)
  const told = { ...myvi, start_km: 45_210 }
  assert.equal(odometerAt(told, trustedReadings(told, []), later).exact, true)
  const read = [{ at: later - 60_000, odo_km: 45_320, odo_source: 'typed' as const }]
  assert.deepEqual(odometerAt(guessed, trustedReadings(guessed, read), later), {
    km: 45_320,
    exact: true,
  })
})
