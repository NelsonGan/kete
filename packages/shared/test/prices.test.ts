import assert from 'node:assert/strict'
import { test } from 'node:test'
import { priceNews } from '../src/index.ts'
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
