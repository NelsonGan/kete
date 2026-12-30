import assert from 'node:assert/strict'
import { test } from 'node:test'
import { budiPrice, litrePrice, priceNews, quoteForAmount, quoteForLitres } from '../src/index.ts'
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
