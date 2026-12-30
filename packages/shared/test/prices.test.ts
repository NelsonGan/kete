import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  budiPrice,
  fillParts,
  litrePrice,
  priceNews,
  quoteForAmount,
  quoteForLitres,
  quoteForReceipt,
} from '../src/index.ts'
import { DEC } from './helpers.ts'

test('next week’s news is the first price that moves, or nothing', () => {
  const now = { ...DEC, date: '2026-12-24' }
  const next = { ...now, date: '2026-12-31' }
  assert.equal(priceNews([now], '2026-12-30'), null)
  assert.equal(priceNews([next, now], '2026-12-30'), null)
  assert.deepEqual(priceNews([{ ...next, ron97: now.ron97 + 5 }, now], '2026-12-30'), {
    date: '2026-12-31',
    grade: '97',
    from: now.ron97,
    to: now.ron97 + 5,
  })
})

test('Sabah diesel at RM2.15 before July never takes litres from the national quota', () => {
  const week = { ...DEC, date: '2026-06-25', diesel: 407, diesel_budi: 407, diesel_east: 215 }
  const input = { week, grade: 'diesel', region: 'sabah', budiLeftMl: 300_000 } as const
  assert.equal(quoteForLitres(10_000, input).amount_sen, 2150)
  assert.equal(quoteForAmount(2150, input).budi_ml, 0)
  assert.equal(budiPrice(week, 'diesel'), null)
  assert.equal(budiPrice({ ...DEC, date: '2026-07-01' }, 'diesel'), 210)
  assert.equal(budiPrice({ ...DEC, date: '2025-09-29' }, '95'), null)
})

test('a driver with a quota sees the BUDI price beside the market’s, and one without only the market’s', () => {
  const week = { ...DEC, date: '2026-12-24' }
  assert.deepEqual(litrePrice(week, '95', 'peninsular', true), { sen: 199, marketSen: 337 })
  assert.deepEqual(litrePrice(week, '95', 'peninsular', false), { sen: 337, marketSen: null })
  assert.deepEqual(litrePrice(week, '97', 'peninsular', true), { sen: week.ron97, marketSen: null })
})

test('a fill past the quota splits into two prices that add up to what was paid', () => {
  const input = { week: DEC, grade: '95', budiLeftMl: 10_000 } as const
  const split = {
    budi: { litres_ml: 10_000, price_sen: 199, amount_sen: 1_990 },
    market: { litres_ml: 20_000, price_sen: 337, amount_sen: 6_740 },
  }
  const quote = quoteForLitres(30_000, input)
  assert.deepEqual(fillParts(quote.amount_sen, quote), split)
  // Typed from a receipt, or saved again, it holds the average price.
  const receipt = quoteForReceipt(8_730, 30_000, input, true)
  const parts = fillParts(8_730, receipt)
  assert.ok(parts && receipt.price_sen === 291)
  assert.equal(parts.budi.price_sen, 199)
  assert.equal(parts.budi.amount_sen + parts.market.amount_sen, 8_730)
  // Pump rounding on a few drops of quota does not turn RM1.99 into another price.
  const drops = quoteForAmount(5_000, { ...input, budiLeftMl: 300 })
  assert.equal(fillParts(5_000, drops)?.budi.price_sen, 199)
  // Nor do a few drops past it, when the average rounds to RM1.99 as well.
  for (const [sen, left] of [
    [500, 2_504],
    [141, 700],
  ] as const) {
    const tail = quoteForAmount(sen, { ...input, budiLeftMl: left })
    assert.equal(fillParts(sen, tail)?.budi.price_sen, 199)
  }
})

test('a pump meter at the market price becomes what a driver with quota left paid', () => {
  const read = (sen: number, ml: number, budiLeftMl: number, card = true) =>
    quoteForReceipt(sen, ml, { week: DEC, grade: '95', budiLeftMl }, card)
  const paid = read(7_380, 21_899, 200_000)
  assert.deepEqual([paid.amount_sen, paid.budi_ml, paid.price_sen], [4_358, 21_899, 199])
  // Only the litres left are subsidised.
  const split = read(7_380, 21_900, 10_000)
  assert.deepEqual([split.amount_sen, split.budi_ml], [6_000, 10_000])
  // No quota left, no MyKad, or a price that was already paid: the figures stay.
  for (const [quote, sen, budi] of [
    [read(7_380, 21_900, 0), 7_380, 0],
    [read(7_380, 21_900, 200_000, false), 7_380, 0],
    [read(4_358, 21_900, 200_000), 4_358, 21_900],
    [read(7_380, 2_000, 200_000), 7_380, 0],
    // Drops of quota never make it dearer, and a receipt a little under the meter is no meter.
    [read(7_379, 21_900, 5), 7_379, 0],
    [read(7_298, 21_900, 200), 7_298, 0],
  ] as const)
    assert.deepEqual([quote.amount_sen, quote.budi_ml], [sen, budi])
})

test('a fill at one price has no parts', () => {
  const at = (budiLeftMl: number) => quoteForLitres(30_000, { week: DEC, grade: '95', budiLeftMl })
  assert.equal(fillParts(5_970, at(200_000)), null)
  assert.equal(fillParts(10_110, at(0)), null)
  assert.equal(fillParts(1_000, at(10_000)), null)
  assert.equal(fillParts(8_730, { ...at(10_000), market_sen: null }), null)
  // A part too small for the pump to show, on either side.
  for (const left of [3, 29_996, 29_999])
    assert.equal(fillParts(at(left).amount_sen, at(left)), null)
  // Too little quota on a typed receipt to tell its price from rounding.
  const tiny = quoteForReceipt(166, 500, { week: DEC, grade: '95', budiLeftMl: 0 }, true)
  assert.ok(tiny.budi_ml > 0)
  assert.equal(fillParts(166, tiny), null)
})
