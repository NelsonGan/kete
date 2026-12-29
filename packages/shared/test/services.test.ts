import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ServicePriceList } from '../src/reference.ts'
import type { Vehicle } from '../src/schema.ts'
import {
  nextVisit,
  officialService,
  planEachSen,
  planYears,
  serviceListsFor,
  servicePlansFor,
  serviceVisits,
  visitNote,
} from '../src/services.ts'

const list = (more: Partial<ServicePriceList>): ServicePriceList => ({
  make: 'Perodua',
  model: 'Myvi',
  name: '',
  source: 'https://example.com',
  parts: [
    ['Engine Oil', 'engine_oil', 10_000],
    ['Drain Plug Gasket', null, 300],
  ],
  bills: [
    [0, []],
    [15_100, [0, 1], 5_000, 400, 600],
  ],
  visits: [
    [1_000, 1, 0],
    [10_000, 6, 1],
    [20_000, 12, 1],
  ],
  ...more,
})
const car = {
  kind: 'car',
  make: 'Perodua',
  model: 'Myvi',
  year: 2023,
  cc: 1_496,
  power: 'petrol',
  region: 'peninsular',
} as Vehicle

test('a bill opens up into lines that come to its total', () => {
  const [first, second] = serviceVisits(list({}))
  assert.equal(first?.sen, 0)
  assert.equal(second?.km, 10_000)
  const parts = second?.parts.reduce((sum, p) => sum + (p.sen ?? 0), 0) ?? 0
  assert.equal(parts + 5_000 + 400 - 600, second?.sen)
})

test('the list for this year and engine comes first, and the others can still be picked', () => {
  const lists = [
    list({ name: '1.3', cc: 1_329, from: 2022 }),
    list({ name: '1.5 old', cc: 1_496, from: 2017, to: 2021 }),
    list({ name: '1.5', cc: 1_496, from: 2022 }),
    list({ make: 'Proton', model: 'Saga' }),
  ]
  assert.deepEqual(
    serviceListsFor(car, lists).map((l) => l.name),
    ['1.5', '1.3', '1.5 old'],
  )
  assert.deepEqual(serviceListsFor({ ...car, model: 'Myvi GT' }, lists), [])
  assert.deepEqual(serviceListsFor({ ...car, kind: 'motorcycle' }, lists), [])
})

test('Sabah and Sarawak see their own prices', () => {
  const lists = [
    list({ name: 'west', region: 'peninsular' }),
    list({ name: 'east', region: 'east' }),
  ]
  const names = (region: Vehicle['region']) =>
    serviceListsFor({ ...car, region }, lists).map((l) => l.name)
  assert.deepEqual(names('peninsular'), ['west'])
  assert.deepEqual(names('sabah'), ['east'])
})

test('a hybrid is not given the petrol list first', () => {
  const lists = [list({ name: 'petrol', power: 'petrol' }), list({ name: 'HEV', power: 'hybrid' })]
  assert.equal(serviceListsFor({ ...car, power: 'hybrid' }, lists)[0]?.name, 'HEV')
  assert.equal(serviceListsFor(car, lists)[0]?.name, 'petrol')
})

test('one price is named only when every list that fits agrees on it', () => {
  const dear = list({
    name: 'AT',
    bills: [
      [0, []],
      [20_000, []],
    ],
  })
  assert.equal(officialService(car, 10_000, [list({})])?.sen ?? null, 15_100)
  assert.equal(officialService(car, 10_000, [list({}), dear])?.sen ?? null, null)
  assert.equal(officialService(car, 10_000, [list({ to: 2020 })])?.sen ?? null, null)
  assert.equal(officialService(car, 15_000, [list({})])?.sen ?? null, null)
  const hybrid = list({ name: 'HEV', power: 'hybrid', bills: dear.bills })
  assert.equal(officialService(car, 10_000, [list({}), hybrid])?.sen ?? null, 15_100)
})

test('the next visit is the first one still to come', () => {
  const visits = serviceVisits(list({}))
  assert.equal(nextVisit(visits, 9_999), 1)
  assert.equal(nextVisit(visits, 10_000), 2)
  assert.equal(nextVisit(visits, 90_000), -1)
})

test('a plan is only for the engine and fuel it is sold for', () => {
  const plan = (name: string, cc: number, power: 'petrol' | 'diesel') => ({
    make: 'Perodua',
    model: 'Myvi',
    name,
    cc,
    power,
    sen: 285_000,
    source: 'https://example.com',
  })
  const plans = [
    plan('1.3', 1_300, 'petrol'),
    plan('1.5', 1_500, 'petrol'),
    plan('D', 1_500, 'diesel'),
  ]
  const names = (vehicle: Vehicle) => servicePlansFor(vehicle, plans).map((p) => p.name)
  assert.deepEqual(names(car), ['1.5'])
  assert.deepEqual(names({ ...car, cc: 1_800 }), [])
  assert.deepEqual(names({ ...car, power: 'diesel' }), ['D'])
})

test('a motorcycle sees motorcycle lists only', () => {
  const lists = [list({ name: 'car' }), list({ name: 'bike', kind: 'motorcycle' })]
  assert.deepEqual(
    serviceListsFor({ ...car, kind: 'motorcycle' }, lists).map((l) => l.name),
    ['bike'],
  )
})

test('a free visit and a list without tax are not held against a bill as they are', () => {
  assert.equal(officialService(car, 1_000, [list({})]), null)
  assert.deepEqual(officialService(car, 10_000, [list({ noTax: true })]), {
    sen: 15_100,
    noTax: true,
  })
})

test('a diesel or an engine is never the price of a petrol or an electric car', () => {
  const diesel = list({ power: 'diesel' })
  assert.equal(officialService(car, 10_000, [diesel]), null)
  assert.equal(officialService({ ...car, power: 'diesel' }, 10_000, [diesel])?.sen, 15_100)
  assert.equal(
    officialService({ ...car, power: 'ev', cc: null }, 10_000, [list({ cc: 1_500 })]),
    null,
  )
})

test('a visit says what it can: checks alone, or a total alone', () => {
  const visit = { km: 1, months: null, sen: 10_800, parts: [], labourSen: 0, taxSen: 0, offSen: 0 }
  const part = { name: 'Oil', job: null, sen: null }
  assert.equal(visitNote({ ...visit, labourSen: 10_000, taxSen: 800 }), 'check')
  assert.equal(visitNote({ ...visit, sen: 0 }), 'check')
  assert.equal(visitNote(visit), 'total')
  assert.equal(visitNote({ ...visit, parts: [part] }), 'total')
  assert.equal(visitNote({ ...visit, parts: [part], sen: 0 }), null)
  assert.equal(visitNote({ ...visit, parts: [{ ...part, sen: 10_800 }] }), null)
})

test('the plain version comes before a named one that fits as well', () => {
  const lists = [list({ name: 'RS' }), list({ name: '' })]
  assert.deepEqual(
    serviceListsFor(car, lists).map((l) => l.name),
    ['', 'RS'],
  )
})

test('no price is named when a version that could be this car is free or has no such visit', () => {
  const free = list({ name: 'older', visits: [[10_000, 6, 0]] })
  const without = list({ name: 'other', visits: [[7_500, 6, 1]] })
  assert.equal(officialService(car, 10_000, [list({}), free]), null)
  assert.equal(officialService(car, 10_000, [free, list({})]), null)
  assert.equal(officialService(car, 10_000, [list({}), without]), null)
})

test('no price is named when oil is charged on top, or on an island without the tax', () => {
  assert.equal(officialService(car, 10_000, [list({ extra: ['engine_oil'] })]), null)
  assert.equal(officialService({ ...car, region: 'langkawi' }, 10_000, [list({})]), null)
})

test('the right shape comes before the right fuel', () => {
  const lists = [
    list({ name: 'new e-POWER', power: 'hybrid', from: 2026 }),
    list({ name: 'this one', power: 'petrol', from: 2022, to: 2025 }),
  ]
  assert.equal(serviceListsFor({ ...car, power: 'hybrid' }, lists)[0]?.name, 'this one')
})

test('a plan that leaves Langkawi out is not offered there', () => {
  const plan = {
    make: 'Perodua',
    model: 'Myvi',
    name: '',
    sen: 168_800,
    services: 4,
    months: 36,
    region: 'mainland' as const,
    source: 'https://example.com',
  }
  assert.equal(servicePlansFor(car, [plan]).length, 1)
  assert.equal(servicePlansFor({ ...car, region: 'langkawi' }, [plan]).length, 0)
  assert.equal(planEachSen(plan), 42_200)
  assert.equal(planYears(plan), 3)
})
