import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  type Custom,
  checkCustom,
  customChange,
  customise,
  customKey,
  restyle,
  validateRow,
} from '../src/index.ts'
import { myvi } from './helpers.ts'

test('a vehicle keeps what was changed, and one from an older app has nothing changed', () => {
  const custom = { wheel: 'mesh', rim: '#C8A24A' }
  const kept = validateRow('vehicle', { ...myvi, custom })
  assert.ok(kept.ok)
  assert.deepEqual(kept.row.custom, custom)
  const { custom: _, ...older } = myvi
  const plain = validateRow('vehicle', older)
  assert.ok(plain.ok && plain.row.custom === null)
})

test('a choice from a newer app is kept, and what is no choice at all is refused', () => {
  assert.deepEqual(checkCustom({ wheel: 'hologram', neon: '#00FF88' }), {
    wheel: 'hologram',
    neon: '#00FF88',
  })
  const many = Object.fromEntries(
    Array.from({ length: 40 }, (_, i) => [
      `k${'ab'[i % 2]}${'c'.repeat(Math.min(i >> 1, 17))}`,
      'x',
    ]),
  )
  for (const bad of [[], 'mesh', { wheel: 5 }, { wheel: '<b>' }, { 'a b': 'x' }, many]) {
    const result = validateRow('vehicle', { ...myvi, custom: bad })
    assert.equal(result.ok ? null : result.field, 'custom', JSON.stringify(bad))
  }
})

test('putting everything back leaves nothing changed', () => {
  const one = customise(null, { wheel: 'five', roof: '#22262C' })
  assert.deepEqual(one, { wheel: 'five', roof: '#22262C' })
  assert.deepEqual(customise(one, { wheel: null }), { roof: '#22262C' })
  assert.equal(customise(one, { wheel: null, roof: null }), null)
  assert.equal(checkCustom({}), null)
  assert.deepEqual(checkCustom({ wheel: null, rim: '#22262C' }), { rim: '#22262C' })
})

test('two people can each change their own part', () => {
  const opened = { wheel: 'five', roof: '#22262C' }
  const change = customChange(opened, { wheel: 'five', tint: 'dark' })
  assert.deepEqual(change, { roof: null, tint: 'dark' })
  assert.deepEqual(customise({ wheel: 'mesh', roof: '#22262C' }, change), {
    wheel: 'mesh',
    tint: 'dark',
  })
  assert.deepEqual(customChange(null, null), {})
})

test('a new look leaves alone what only a newer app knows', () => {
  assert.deepEqual(restyle({ wheel: 'five', neon: 'blue' } as Custom, { tint: 'dark' }), {
    tint: 'dark',
    neon: 'blue',
  })
  const full = Object.fromEntries(
    Array.from({ length: 24 }, (_, i) => [`new_${'abcdefghijklmnopqrstuvwxyz'[i]}`, 'x']),
  )
  const kept = validateRow('vehicle', {
    ...myvi,
    custom: restyle(full, { wheel: 'mesh', rim: '#C8A24A' }),
  })
  assert.ok(kept.ok)
})

test('a key that every object has is only a key', () => {
  for (const key of ['constructor', '__proto__']) {
    const from = JSON.parse(`{"${key}":"blue"}`) as Custom
    const change = customChange(from, { wheel: 'mesh' })
    assert.deepEqual(
      Object.entries(change).sort(),
      [
        [key, null],
        ['wheel', 'mesh'],
      ].sort(),
    )
    assert.deepEqual(customise(from, change), { wheel: 'mesh' })
  }
})

test('a picture is known by the choices and not by their order', () => {
  assert.equal(customKey(null), '')
  assert.equal(customKey({}), '')
  assert.equal(
    customKey({ wheel: 'five', rim: '#22262C' }),
    customKey({ rim: '#22262C', wheel: 'five' }),
  )
  const keys = new Set<string>()
  const words = ['five', 'split', 'multi', 'mesh', 'dish', 'turbine', 'aero', 'steel']
  for (const wheel of words)
    for (const rim of ['#22262C', '#22262D', '#C8A24A', '#F4F4F2'])
      for (const stance of ['low', 'high', undefined])
        keys.add(customKey({ wheel, rim, ...(stance ? { stance } : {}) } satisfies Custom))
  assert.equal(keys.size, 96)
  for (const key of keys) assert.match(key, /^c[a-z0-9]+$/)
})
