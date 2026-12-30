import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  againstAverage,
  estimatesOf,
  figuresOf,
  fillUse,
  legsOf,
  tanksOf,
  yearOf,
} from '../src/index.ts'
import { at, entry, fill, myvi } from './helpers.ts'

const use = (entries: ReturnType<typeof fill>[], year = 2026) => {
  const options = { kind: 'car', tankMl: 36_000 } as const
  const tanks = tanksOf(entries, options)
  const { estimates } = estimatesOf(entries, options, tanks)
  return fillUse(myvi, entries, { tanks, estimates, legs: [] }, year)
}

const four = [
  fill('2026-11-01', 50_000, 30),
  fill('2026-11-10', 50_390, 30), // 13
  fill('2026-11-20', 50_840, 30), // 15
  fill('2026-12-01', 51_200, 30), // 12
]

test('each fill is set against the average of them all', () => {
  const { unit, average, senPerKm, figures } = use(four)
  assert.equal(unit, 'km/L')
  assert.equal(average?.toFixed(1), '13.3')
  // 90 L at RM1.99 over 1,200 km.
  assert.equal(senPerKm?.toFixed(1), '14.9')
  assert.deepEqual(
    figures.map((f) => [f.km, f.value, f.by, f.mark, f.best]),
    [
      [390, 13, -0.3, 'usual', false],
      [450, 15, 1.7, 'better', true],
      [360, 12, -1.3, 'worse', false],
    ],
  )
})

test('there is no best until three fills in the year have a figure', () => {
  assert.ok(use(four.slice(0, 3)).figures.every((f) => !f.best))
  assert.ok(use(four, 2025).figures.every((f) => !f.best))
})

test('a partial fill has no figure of its own', () => {
  const partial = fill('2026-11-05', 50_200, 10, { full: false })
  const { figures } = use([four[0], partial, four[1]] as typeof four)
  assert.deepEqual(
    figures.map((f) => f.entryId),
    [four[1]?.id],
  )
})

test('a fill that looks missed is left out', () => {
  const { figures } = use([...four, fill('2026-12-10', 52_300, 30)])
  assert.equal(figures.length, 3)
})

test('nothing to go by is not a zero', () => {
  assert.deepEqual(use([]), {
    unit: 'km/L',
    average: null,
    estimated: false,
    senPerKm: null,
    figures: [],
  })
})

test('the difference is between the two figures on screen', () => {
  assert.equal(againstAverage(14.24, 13.05).by, 1.1)
  // 12.35 is written 12.3, and 12.7 less that is 0.4.
  assert.equal(againstAverage(247 / 20, 12.7).by, -0.4)
  assert.deepEqual(againstAverage(13.04, 13.0), { by: 0, mark: 'usual' })
  assert.deepEqual(againstAverage(13, null), { by: 0, mark: 'usual' })
})

test('the best of a year worse than usual is not picked out', () => {
  const { figures } = use([
    fill('2025-10-01', 40_000, 30),
    fill('2025-10-10', 40_600, 30),
    fill('2025-10-20', 41_200, 30),
    fill('2025-11-01', 41_800, 30),
    fill('2026-01-10', 42_160, 30),
    fill('2026-01-20', 42_530, 30),
    fill('2026-02-01', 42_890, 30),
  ])
  assert.equal(figures.filter((f) => f.at >= at('2026-01-01')).length, 3)
  assert.ok(figures.every((f) => !f.best))
})

test('a plug-in hybrid counts the charges between its tanks', () => {
  const charge = (date: string) =>
    entry('charge', at(date), {} as never, { amount_sen: 1_200 }) as ReturnType<typeof fill>
  const plain = use(four).senPerKm as number
  // RM12 over 1,200 km is a sen each. The one before the first full tank is not counted.
  const both = use([...four, charge('2026-11-15'), charge('2026-10-20')]).senPerKm as number
  assert.equal((both - plain).toFixed(2), '1.00')
})

test('an EV is measured by its charges', () => {
  const charge = (date: string, km: number) =>
    entry(
      'charge',
      at(date),
      {
        energy_wh: 50_000,
        place: 'home',
        price_sen: null,
        soc_from: null,
        soc_to: null,
        minutes: null,
      },
      { odo_km: km, odo_source: 'typed', amount_sen: 2_000 },
    )
  const entries = [charge('2026-12-01', 1_000), charge('2026-12-08', 1_300)]
  const got = fillUse(
    { power: 'ev' },
    entries,
    { tanks: [], estimates: [], legs: legsOf(entries, 60_000) },
    2026,
  )
  assert.equal(got.unit, 'km/kWh')
  assert.equal(got.average, 6)
  // 40 sen a kWh, six kilometres on each.
  assert.equal(got.senPerKm?.toFixed(2), '6.67')
  assert.equal(got.figures[0]?.km, 300)
})

test('a year of one kind of spending is twelve months ending with this one', () => {
  const entries = [
    fill('2025-12-31', 40_000, 30),
    fill('2026-01-01', 40_500, 30, { sen: 4_000 }),
    fill('2026-06-01', 45_000, 30, { sen: 6_000 }),
    fill('2026-12-29', 51_000, 30, { sen: 5_000 }),
    entry('wash', at('2026-12-01'), { type: 'snow', by: 'someone', extras: [] } as never, {
      amount_sen: 1_500,
    }),
  ]
  const fuel = yearOf(entries, 'fuel', at('2026-12-28'))
  assert.deepEqual([fuel.sen, fuel.count, fuel.months.length], [10_000, 2, 12])
  assert.deepEqual(fuel.months[0], { month: '2026-01', sen: 4_000 })
  assert.deepEqual(fuel.months.at(-1), { month: '2026-12', sen: 0 })
  assert.equal(yearOf(entries, 'wash', at('2026-12-28')).months.at(-1)?.sen, 1_500)
})

const part = (date: string, km: number | null, litres: number, level: number) =>
  fill(date, km, litres, { full: false, level })

test('without two full tanks the average rests on estimates, and says so', () => {
  const got = use([part('2026-12-01', 50_000, 20, 75), part('2026-12-08', 50_260, 20, 75)])
  assert.equal(got.estimated, true)
  assert.equal(got.average, 13)
  assert.deepEqual(
    got.figures.map((f) => [f.value, f.estimated, f.by, f.mark, f.best]),
    [[13, true, 0, 'usual', false]],
  )
})

test('one measured tank outweighs any number of estimates', () => {
  const got = use([
    ...four.slice(0, 2),
    part('2026-11-20', 50_600, 20, 75),
    part('2026-11-28', 50_800, 20, 75),
  ])
  assert.equal(got.estimated, false)
  assert.equal(got.average, 13)
  assert.deepEqual(
    got.figures.map((f) => f.estimated),
    [false, true, true],
  )
})

test('an export says which figures are estimates', () => {
  const entries = [part('2026-12-01', 50_000, 20, 75), part('2026-12-08', 50_260, 20, 75)]
  assert.deepEqual(
    figuresOf(myvi, [...entries].reverse()).map((f) => [f.entryId, f.value, f.estimated]),
    [[entries[1]?.id, 13, true]],
  )
})
