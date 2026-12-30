import assert from 'node:assert/strict'
import { test } from 'node:test'
import { costWord } from '../src/costs.ts'

test('an EV is charged, and everything else is filled', () => {
  assert.equal(costWord('fuel', { power: 'ev' }), 'charge')
  // A plug-in hybrid does both, so it keeps the wider word.
  for (const power of ['petrol', 'diesel', 'hybrid', 'phev'] as const)
    assert.equal(costWord('fuel', { power }), 'fuel')
  assert.equal(costWord('toll', { power: 'ev' }), 'toll')
})
