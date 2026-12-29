import assert from 'node:assert/strict'
import { test } from 'node:test'
import { keep, recall } from '../src/client/saved.ts'

function browser(value?: string) {
  const items = new Map(value === undefined ? [] : [['kete.vehicle', value]])
  const storage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, text: string) => void items.set(key, text),
  } as Storage
  return () => storage
}
const car = { id: 'proton-saga', year: 2019, engine: '1.3', paint: '#2fb6a8' }

test('the car and the plate are kept apart, and either can change alone', () => {
  const at = browser()
  assert.deepEqual(recall(at), { car: undefined, plate: undefined })
  keep({ car }, at)
  keep({ plate: 'KETE 0123' }, at)
  assert.deepEqual(recall(at), { car, plate: 'KETE 0123' })
  keep({ car: { ...car, year: 2023 } }, at)
  assert.deepEqual(recall(at), { car: { ...car, year: 2023 }, plate: 'KETE 0123' })
  keep({ plate: undefined }, at)
  assert.deepEqual(recall(at), { car: { ...car, year: 2023 }, plate: undefined })
})

test('what is not as it was written is left out', () => {
  for (const bad of ['', 'null', '[]', '7', '{', '{"car":{"id":4},"plate":9}'])
    assert.deepEqual({ ...recall(browser(bad)) }.car, undefined, bad)
  const odd = JSON.stringify({ car: { ...car, paint: 'red' }, plate: '<b>kete0123' })
  assert.deepEqual(recall(browser(odd)), { car: undefined, plate: 'BKETE 0123' })
})

test('a browser that refuses storage still gets the page', () => {
  const refuse = () => {
    throw new Error('SecurityError')
  }
  assert.deepEqual(recall(refuse), {})
  keep({ car }, refuse)
})
