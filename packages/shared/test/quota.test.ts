import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  eachDriver,
  litresByDay,
  marketCost,
  newId,
  type Person,
  quotaLitres,
  quotaState,
  quoteForAmount,
  quoteForLitres,
  wholeDriver,
  withOwnBudi,
} from '../src/index.ts'
import { at, DEC, fill, P } from './helpers.ts'

const steps = [
  { from: '2025-09-30', litres: 300 },
  { from: '2026-04-01', litres: 200 },
  { from: '2026-10-01', litres: 300 },
]
const aina = { id: P, quota_ml: null, balance_ml: null, balance_at: null }
const december = [
  fill('2026-11-29', 57_000, 30),
  fill('2026-12-02', 57_300, 30.15),
  fill('2026-12-09', 57_630, 27.64),
  fill('2026-12-17', 57_804, 29.15),
  fill('2026-12-23', 58_162, 31.16),
  fill('2026-12-28', 58_630, 30.15),
]

test('December: five fills, 148 of 300 L, 152 left until Friday', () => {
  const state = quotaState(aina, december, steps, at('2026-12-28', 10))
  assert.equal(state.quotaMl, 300_000)
  assert.equal(Math.round(state.usedMl / 1000), 148)
  assert.equal(Math.round(state.leftMl / 1000), 152)
  assert.equal(state.resetsOn, '2027-01-01')
  assert.equal(state.daysLeft, 4)
  assert.equal(state.fills.length, 5)
  assert.equal(Math.round(state.paceMl / 1000), 164)
})

test('the limit is dated, not a constant', () => {
  assert.equal(quotaLitres(steps, '2025-12'), 300)
  assert.equal(quotaLitres(steps, '2026-04'), 200)
  assert.equal(quotaLitres(steps, '2026-12'), 300)
})

test('an official balance becomes the starting point, and shows what is missing', () => {
  const checked = { ...aina, balance_ml: 124_000, balance_at: at('2026-12-28', 9, 50) }
  const state = quotaState(checked, december, steps, at('2026-12-28', 10))
  assert.equal(state.leftMl, 124_000)
  assert.equal(Math.round(state.unexplainedMl / 1000), 28)
  // A fill after the check comes off the official figure.
  const later = quotaState(
    checked,
    [...december, fill('2026-12-30', 58_900, 20)],
    steps,
    at('2026-12-30', 12),
  )
  assert.equal(later.leftMl, 104_000)
})

test('more left than the usual quota means a bigger quota, not negative litres', () => {
  const driver = { ...aina, quota_ml: null, balance_ml: 450_000, balance_at: at('2026-12-20') }
  const state = quotaState(driver, [], steps, at('2026-12-21'))
  assert.deepEqual([state.quotaMl, state.usedMl, state.leftMl], [450_000, 0, 450_000])
})

test('fewer litres gone than were logged is a difference, not a bigger quota', () => {
  const fills = [fill('2026-12-02', 57_300, 60), fill('2026-12-09', 57_630, 40)]
  const driver = { ...aina, balance_ml: 250_000, balance_at: at('2026-12-20') }
  const state = quotaState(driver, fills, steps, at('2026-12-21'))
  assert.deepEqual(
    [state.quotaMl, state.usedMl, state.leftMl, state.unexplainedMl],
    [300_000, 50_000, 250_000, -50_000],
  )
})

test('a balance above the quota raises it to the balance, whatever was logged', () => {
  const driver = { ...aina, balance_ml: 450_000, balance_at: at('2026-12-20') }
  const state = quotaState(driver, [fill('2026-12-02', 57_300, 40)], steps, at('2026-12-21'))
  assert.deepEqual(
    [state.quotaMl, state.usedMl, state.leftMl, state.unexplainedMl],
    [450_000, 0, 450_000, -40_000],
  )
})

test('two fills on one day add up, past what a day is drawn at', () => {
  const twice = [fill('2026-12-02', 57_300, 55), fill('2026-12-02', 57_900, 10)]
  const { fills } = quotaState(aina, twice, steps, at('2026-12-21'))
  assert.deepEqual([...litresByDay(fills)], [['2026-12-02', 65_000]])
})

test('last month’s balance says nothing about this month', () => {
  const stale = { ...aina, balance_ml: 10_000, balance_at: at('2026-11-20') }
  assert.equal(quotaState(stale, [], steps, at('2026-12-01')).leftMl, 300_000)
})

test('an e-hailing driver keeps their own quota', () => {
  const driver = { ...aina, quota_ml: 800_000 }
  assert.equal(quotaState(driver, [], steps, at('2026-12-01')).quotaMl, 800_000)
})

test('RM60 is 30.15 L within the quota', () => {
  const quote = quoteForAmount(6_000, { week: DEC, grade: '95', budiLeftMl: 182_000 })
  assert.deepEqual(quote, {
    amount_sen: 6_000,
    litres_ml: 30_150,
    budi_ml: 30_150,
    price_sen: 199,
    market_sen: 337,
  })
  assert.equal(marketCost(30_150, 337), 10_161)
})

test('30.15 L with 12 L of quota left costs RM85.05', () => {
  const quote = quoteForLitres(30_150, { week: DEC, grade: '95', budiLeftMl: 12_000 })
  assert.equal(quote.budi_ml, 12_000)
  assert.equal(quote.amount_sen, 2_388 + 6_117)
})

test('an amount past the quota buys the rest at the market price', () => {
  const quote = quoteForAmount(8_505, { week: DEC, grade: '95', budiLeftMl: 12_000 })
  assert.equal(quote.budi_ml, 12_000)
  assert.ok(Math.abs(quote.litres_ml - 30_150) <= 10)
})

test('RON97 never draws on a quota', () => {
  const quote = quoteForAmount(6_000, { week: DEC, grade: '97', budiLeftMl: 200_000 })
  assert.equal(quote.budi_ml, 0)
  assert.equal(quote.price_sen, 370)
})

test('a backdated fill sees only earlier fills and balance checks, down to the minute', () => {
  const driver = { ...aina, balance_ml: 10_000, balance_at: at('2026-12-09', 10) }
  const before = quotaState(driver, december, steps, at('2026-12-09', 9, 40))
  assert.deepEqual([before.leftMl, before.checkedAt, before.fills.length], [269_850, null, 1])
  assert.equal(quotaState(driver, december, steps, at('2026-12-09', 9, 42)).leftMl, 242_210)
})

test('a driver in two garages is one driver with one quota', () => {
  const row = (garage_id: string, over: Partial<Person> = {}): Person => ({
    id: newId(),
    garage_id,
    user_id: 'sister',
    name: 'Sister',
    budi: true,
    quota_ml: null,
    balance_ml: null,
    balance_at: null,
    sort: 0,
    ...over,
  })
  const shared = row('shared')
  const own = row('own')
  const brother = row('shared', { user_id: 'brother' })
  // Nobody without the app is taken for somebody else without it.
  const mum = row('shared', { user_id: null })
  const dad = row('shared', { user_id: null })
  const people = [shared, brother, mum, dad, own]
  assert.deepEqual(eachDriver(people, 'own'), [own, brother, mum, dad])
  assert.deepEqual(eachDriver(people, null), [shared, brother, mum, dad])

  const without = { ...own, budi: false }
  assert.deepEqual(
    withOwnBudi([shared, brother, mum, without], 'own').map((p) => p.budi),
    [false, true, true, false],
    'their own garage says whether they have a quota',
  )

  const fills = [
    { ...fill('2026-12-02', 57_300, 30), person_id: own.id },
    { ...fill('2026-12-09', 57_630, 20), person_id: shared.id },
    { ...fill('2026-12-10', 57_700, 40), person_id: brother.id },
  ]
  const left = (person: Person, all = people, now = at('2026-12-28')) =>
    quotaState(wholeDriver(person, all, now), fills, steps, now).leftMl
  assert.equal(left(own), 250_000)
  assert.equal(left(shared), 250_000)
  assert.equal(left(brother), 260_000)

  const checked = { ...shared, balance_ml: 100_000, balance_at: at('2026-12-20') }
  assert.equal(left(own, [checked, own]), 100_000, 'a balance typed in on either row')
  const eHailing = { ...own, quota_ml: 600_000 }
  assert.equal(left(shared, [shared, eHailing]), 550_000, 'and a bigger limit')
  const smaller = { ...shared, quota_ml: 300_000 }
  assert.equal(left(smaller, [smaller, eHailing]), left(eHailing, [smaller, eHailing]))
  const early = { ...own, balance_ml: 200_000, balance_at: at('2026-12-05') }
  const both = [checked, early]
  assert.equal(left(early, both, at('2026-12-10')), 180_000, 'a later check is not known yet')
})
