import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  type FillContext,
  fillAdvice,
  type MonthSummary,
  type Tank,
  thirstier,
  whatChanged,
} from '../src/index.ts'
import { DEC } from './helpers.ts'

const now = { ...DEC, date: '2026-12-24' }
const next = { ...now, date: '2026-12-31', ron97: now.ron97 + 8, ron95: now.ron95 - 20 }
const car = (extra: Partial<FillContext> = {}): FillContext => ({
  vehicleId: 'v',
  grade: '97',
  region: 'peninsular',
  roomMl: 30_000,
  budiLeftMl: 200_000,
  ...extra,
})

test('RON97 up 8 sen: filling 30 litres tonight saves RM2.40', () => {
  assert.deepEqual(fillAdvice([now, next], '2026-12-30', car()), {
    when: 'tonight',
    from: '2026-12-31',
    bySen: 8,
    savesSen: 240,
  })
})

test('within the quota the price is the same, so there is nothing to say', () => {
  assert.equal(fillAdvice([now, next], '2026-12-30', car({ grade: '95' })), null)
})

test('past the quota it is the market price that counts, and it can pay to wait', () => {
  const advice = fillAdvice([now, next], '2026-12-30', car({ grade: '95', budiLeftMl: 0 }))
  assert.deepEqual([advice?.when, advice?.bySen, advice?.savesSen], ['wait', 20, 600])
})

test('no new price, a full tank or a few sen are not news', () => {
  assert.equal(fillAdvice([now], '2026-12-30', car()), null)
  assert.equal(fillAdvice([now, next], '2026-12-30', car({ roomMl: 2_000 })), null)
})

const tank = (kmPerL: number, i: number): Tank => ({
  entryId: String(i),
  from: i,
  at: i + 1,
  fromKm: 0,
  toKm: 450,
  km: 450,
  litresMl: (450 / kmPerL) * 1000,
  amountSen: 6_000,
  kmPerL,
  fills: [],
  suspect: null,
})
const run = (...rates: number[]) => thirstier(rates.map(tank))

test('two thirsty tanks in a row are worth a look, one is traffic', () => {
  const more = run(15, 15.4, 14.8, 15.2, 15, 13.1, 13)
  assert.ok(more && more > 0.13 && more < 0.18, String(more))
  assert.equal(run(15, 15.4, 14.8, 15.2, 15, 15.1, 12), null)
  assert.equal(run(15, 15, 13, 13), null)
  assert.equal(run(15, 15.4, 14.8, 15.2, 15, 16, 16), null)
})

test('the one thing that changed is the group that moved most', () => {
  const month = (groups: [string, number][]) =>
    ({
      costs: {
        totalSen: groups.reduce((sum, [, sen]) => sum + sen, 0),
        groups: groups.map(([group, sen]) => ({ group, sen, count: 1 })),
      },
    }) as unknown as MonthSummary
  assert.deepEqual(
    whatChanged(
      month([
        ['fuel', 29_500],
        ['care', 4_600],
      ]),
      month([
        ['fuel', 29_000],
        ['care', 24_086],
      ]),
    ),
    { group: 'care', bySen: -19_486 },
  )
  assert.equal(whatChanged(month([['fuel', 100]]), month([])), null)
})

test('an empty quota resets on the first even if the market price goes up', () => {
  const january = { ...now, date: '2027-01-01', ron95: 350 }
  const driver = car({ grade: '95', budiLeftMl: 0, resetsOn: '2027-01-01', nextQuotaMl: 300_000 })
  assert.deepEqual(fillAdvice([now, january], '2026-12-31', driver), {
    when: 'wait',
    from: january.date,
    bySen: 138,
    savesSen: 4140,
    reset: '2027-01-01',
  })
  assert.equal(
    fillAdvice([now, january], '2026-12-31', { ...driver, nextQuotaMl: 0 })?.when,
    'tonight',
  )
})
