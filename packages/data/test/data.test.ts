import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findRoute, notOn, quotaLitres, roadTaxSen, type Vehicle } from '@kete/shared'
import { highways } from '../src/highways.ts'
import { careJobs, cityTolls, reference, servicePrices, weatherAreas } from '../src/index.ts'

const tax = (v: Partial<Vehicle>) =>
  roadTaxSen(
    {
      kind: 'car',
      power: 'petrol',
      body: 'hatch',
      cc: null,
      motor_kw: null,
      region: 'peninsular',
      saloon: null,
      ...v,
    },
    reference.roadTax,
  )

test('road tax for vehicles people know', () => {
  assert.equal(tax({ cc: 1496 }), 9_000) // Myvi 1.5
  assert.equal(tax({ cc: 1332, body: 'sedan' }), 7_000) // Saga
  assert.equal(tax({ cc: 1798, body: 'sedan' }), 27_920) // Civic 1.8
  assert.equal(tax({ cc: 1798, body: 'suv' }), 35_940) // the same engine in an SUV
  assert.equal(tax({ cc: 1798, body: 'suv', saloon: true }), 27_920) // registered as a saloon
  assert.equal(tax({ kind: 'motorcycle', body: 'kapcai', cc: 125 }), 200)
  assert.equal(tax({ kind: 'motorcycle', body: 'sport', cc: 399 }), 18_000)
})

test('electric road tax matches the published examples', () => {
  const ev = (kw: number) => tax({ power: 'ev', motor_kw: kw })
  // Dolphin, e-Lite, Atto 3 / QV-E, e.MAS 7, Model 3, Model Y, Seal Performance.
  assert.deepEqual(
    [70, 100, 150, 160, 208, 220, 390].map(ev),
    [4_000, 7_000, 16_000, 18_000, 28_000, 30_500, 96_500],
  )
  assert.equal(ev(85), 6_000) // e.MAS 5, on the design board
  assert.equal(tax({ kind: 'motorcycle', power: 'ev', motor_kw: 11 }), 600)
})

test('the quota follows its history', () => {
  assert.equal(quotaLitres(reference.budi95.quota, '2026-03'), 300)
  assert.equal(quotaLitres(reference.budi95.quota, '2026-08'), 200)
  assert.equal(quotaLitres(reference.budi95.quota, '2026-12'), 300)
})

test('routes people drive: distance, toll and expressways', () => {
  const route = (from: string, to: string) => {
    const found = findRoute(highways, from, to)
    assert.ok(found, `${from} to ${to}`)
    return found
  }
  const penang = route('kl', 'butterworth')
  assert.ok(penang.km > 330 && penang.km < 380, String(penang.km))
  assert.ok(Math.abs(penang.tollSen - 3_551) < 120, String(penang.tollSen))
  assert.deepEqual(penang.highways[0], 'E1')
  assert.ok(penang.stops.length >= 4)
  assert.ok(penang.stops.every((s, i, all) => i === 0 || s.atKm >= (all[i - 1]?.atKm ?? 0)))

  const johor = route('kl', 'johor-bahru')
  assert.ok(johor.km > 300 && johor.km < 370, String(johor.km))
  assert.ok(johor.highways.includes('E2'))
  assert.ok(route('kl', 'kuala-terengganu').highways.includes('E8'))
  assert.ok(route('dungun', 'kuala-terengganu').km < 85)
  assert.ok(route('kl', 'lumut').hours < 3.2)
})

test('every town on each side of the sea can be reached from its capital', () => {
  for (const place of highways.places) {
    const start = ['Sabah', 'Sarawak'].includes(place.state)
      ? place.state === 'Sabah'
        ? 'kota-kinabalu'
        : 'kuching'
      : 'kl'
    if (place.id !== start) assert.ok(findRoute(highways, start, place.id), place.id)
  }
})

test('jobs, prices, tolls and weather areas are usable', () => {
  assert.ok(careJobs.every((j) => j.car || j.motorcycle))
  assert.ok(careJobs.find((j) => j.id === 'chain_lube')?.motorcycle)
  assert.ok(servicePrices.every((p) => p.visits.every((v) => v.sen > 2_000)))
  assert.ok(cityTolls.every((t) => t.sen >= 0 && t.sen < 3_000))
  assert.equal(weatherAreas.length, 168)
})

test('island rates keep small engines at the base rate and halve larger engines and EVs', () => {
  for (const region of ['langkawi', 'labuan'] as const) {
    assert.equal(tax({ region, cc: 1000 }), 2000)
    assert.equal(tax({ region, cc: 1496 }), region === 'langkawi' ? 4500 : 3600)
    assert.equal(tax({ region, power: 'ev', motor_kw: 100 }), 3500)
    assert.equal(tax({ region, kind: 'motorcycle', cc: 150 }), 200)
    const mainland = region === 'langkawi' ? 'peninsular' : 'sabah'
    const bike = { kind: 'motorcycle', cc: 151 } as const
    assert.equal(tax({ ...bike, region }), Number(tax({ ...bike, region: mainland })) / 2)
  }
})

test('reminders are hidden for exactly the parts a kind of car does not have', () => {
  for (const power of ['petrol', 'hybrid', 'phev', 'diesel', 'ev'] as const) {
    const none = notOn({ kind: 'car', power, body: 'hatch' })
    none.delete('service')
    const without = careJobs.filter((j) => j.car && !j.car.powers.includes(power)).map((j) => j.id)
    assert.deepEqual([...none].sort(), without.sort(), power)
  }
})
