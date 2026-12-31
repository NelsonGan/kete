import assert from 'node:assert/strict'
import { test } from 'node:test'
import { yearlySaving } from '../src/index.ts'

const at = (price: number, currencyCode = 'MYR') => ({ price, currencyCode })

test('a year is compared with twelve months, and never promises more than it saves', () => {
  assert.equal(yearlySaving(at(60), at(10)), 50)
  assert.equal(yearlySaving(at(79.9), at(9.9)), 32)
  assert.equal(yearlySaving(at(90), at(10)), 25)
})

test('nothing is said without both prices, in two currencies or for next to nothing', () => {
  assert.equal(yearlySaving(at(60), undefined), null)
  assert.equal(yearlySaving(undefined, at(10)), null)
  assert.equal(yearlySaving(at(60, 'SGD'), at(10)), null)
  assert.equal(yearlySaving(at(60), at(0)), null)
  assert.equal(yearlySaving(at(118), at(10)), null)
  assert.equal(yearlySaving(at(130), at(10)), null)
  assert.equal(yearlySaving(at(0.01), at(1e9)), null)
  assert.equal(yearlySaving(at(60), at(Number.POSITIVE_INFINITY)), null)
})
