import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  affordable,
  applyBands,
  type Band,
  balanceAfter,
  costsBetween,
  coverState,
  effectiveFromFlat,
  flatFromEffective,
  formatAmount,
  formatKm,
  formatLitres,
  formatRm,
  formatRmShort,
  formatSen,
  loan,
  monthRange,
  nextNcd,
  premiumAfterNcd,
  shareTicks,
  spendByDay,
} from '../src/index.ts'
import { at, entry, fill } from './helpers.ts'

test('RM touches the number and sen are always shown', () => {
  assert.equal(formatRm(48_460), 'RM484.60')
  assert.equal(formatRm(593_300), 'RM5,933.00')
  assert.equal(formatRm(-3_805), '-RM38.05')
  assert.equal(formatRm(5), 'RM0.05')
  assert.equal(formatAmount(6_000), '60.00')
  assert.equal(formatRmShort(6_000), 'RM60')
  assert.equal(formatRmShort(6_050), 'RM60.50')
  assert.equal(formatLitres(30_150), '30.15')
  assert.equal(formatLitres(4_500), '4.5')
  assert.equal(formatLitres(300_000), '300')
  assert.equal(formatKm(58_630), '58,630')
  assert.equal(formatSen(32.57), '32.6')
})

test('a month splits by where the money went', () => {
  const entries = [
    fill('2026-12-02', null, 30.15, { sen: 6_000 }),
    fill('2026-12-09', null, 27.64, { sen: 5_500 }),
    entry('toll', at('2026-12-20'), { to: 'Juru' }, { amount_sen: 3_550 }),
    entry('parking', at('2026-12-21'), {}, { amount_sen: 400 }),
    entry(
      'wash',
      at('2026-12-19'),
      { type: 'hand', by: 'someone', extras: [] },
      { amount_sen: 1_800 },
    ),
    entry('odometer', at('2026-12-22'), {}),
    fill('2027-01-01', null, 30, { sen: 9_999 }),
  ]
  const [from, to] = monthRange('2026-12')
  const costs = costsBetween(entries, from, to)
  assert.equal(costs.totalSen, 17_250)
  assert.deepEqual(costs.groups, [
    { group: 'fuel', sen: 11_500, count: 2 },
    { group: 'toll', sen: 3_950, count: 2 },
    { group: 'wash', sen: 1_800, count: 1 },
  ])
  const days = spendByDay(entries, '2026-12')
  assert.equal(days.length, 31)
  assert.deepEqual(days[18], { date: '2026-12-19', sen: 1_800, group: 'wash' })
})

test('ticks always add up, and a small cost still shows', () => {
  const ticks = shareTicks([29_500, 12_560, 4_600, 1_800], 60)
  assert.equal(
    ticks.reduce((a, b) => a + b, 0),
    60,
  )
  assert.ok(ticks.every((t) => t >= 1))
  assert.deepEqual(shareTicks([1, 1_000_000], 50), [1, 49])
  assert.deepEqual(shareTicks([0, 0], 50), [0, 0])
  assert.equal(
    shareTicks([1, 1, 1, 1_000], 3).reduce((a, b) => a + b, 0),
    3,
  )
})

test('a flat rate costs nearly twice what it says', () => {
  const result = loan({
    priceSen: 5_000_000,
    depositSen: 500_000,
    rate: 3,
    kind: 'flat',
    months: 84,
  })
  assert.equal(result.borrowedSen, 4_500_000)
  assert.equal(result.interestSen, 945_000)
  assert.equal(result.monthlySen, Math.round((4_500_000 + 945_000) / 84))
  assert.ok(result.effectiveRate > 5.4 && result.effectiveRate < 5.8, String(result.effectiveRate))
})

test('flat and effective convert back to each other', () => {
  for (const months of [36, 60, 84, 108]) {
    for (const flat of [1.98, 2.5, 3.4, 5]) {
      const back = flatFromEffective(effectiveFromFlat(flat, months), months)
      assert.ok(Math.abs(back - flat) < 0.001)
    }
  }
})

test('the balance reaches nothing at the end, and the budget works backwards', () => {
  const result = loan({
    priceSen: 8_000_000,
    depositSen: 800_000,
    rate: 4.5,
    kind: 'effective',
    months: 108,
  })
  assert.equal(balanceAfter(result, 108), 0)
  assert.ok(Math.abs(balanceAfter(result, 0) - result.borrowedSen) < 100)
  const price = affordable({
    monthlySen: result.monthlySen,
    depositSen: 800_000,
    rate: 4.5,
    kind: 'effective',
    months: 108,
  })
  assert.ok(Math.abs(price - 8_000_000) < 200)
})

test('road tax bands: 1,496 cc is RM90, 1,798 cc is progressive', () => {
  const saloon: Band[] = [
    { upTo: 1_000, baseSen: 2_000, perUnitSen: 0, over: 0 },
    { upTo: 1_200, baseSen: 5_500, perUnitSen: 0, over: 1_000 },
    { upTo: 1_400, baseSen: 7_000, perUnitSen: 0, over: 1_200 },
    { upTo: 1_600, baseSen: 9_000, perUnitSen: 0, over: 1_400 },
    { upTo: 1_800, baseSen: 20_000, perUnitSen: 40, over: 1_600 },
    { upTo: null, baseSen: 28_000, perUnitSen: 50, over: 1_800 },
  ]
  assert.equal(applyBands(saloon, 1_496), 9_000)
  assert.equal(applyBands(saloon, 1_798), 27_920)
})

test('cover can be renewed from two months before it ends', () => {
  const early = coverState('2027-03-08', '2026-12-28')
  assert.deepEqual(
    [early.daysLeft, early.renewFrom, early.canRenew, early.status],
    [70, '2027-01-08', false, 'fine'],
  )
  assert.equal(coverState('2027-03-08', '2027-01-08').status, 'renewable')
  assert.equal(coverState('2027-03-08', '2027-03-08').status, 'soon')
  assert.equal(coverState('2027-03-08', '2027-03-09').status, 'expired')
})

test('a year without a claim takes 38.33% to 45%', () => {
  const steps = [0, 25, 30, 38.33, 45, 55]
  assert.equal(nextNcd(steps, 38.33), 45)
  assert.equal(nextNcd(steps, 55), 55)
  assert.equal(premiumAfterNcd(74_210, 38.33, 45), 66_184)
})
