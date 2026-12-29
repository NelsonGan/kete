import assert from 'node:assert/strict'
import { test } from 'node:test'
import { keep, keepShown, recall, recallShown } from '../src/client/saved.ts'
import { pack, unpack } from '../src/list.ts'
import { everyModel, makes } from '../src/rides.ts'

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

test('a kept car brings its own figures and picture, and only its own', () => {
  const all = unpack(pack(everyModel, makes))
  const mine = { ...car, id: 'mazda-mx-5', year: 2020, engine: '2.0 soft top' }
  const drawn = { of: 'it', aspect: 3, src: 'data:image/webp;base64,AA' }
  const at = browser()
  assert.equal(recallShown(mine, at), null)
  keepShown({ list: '/a.json', packed: all.only(mine.id), drawn }, at)
  const back = recallShown(mine, at)
  assert.equal(back?.list, '/a.json')
  assert.deepEqual(back?.drawn, drawn)
  assert.deepEqual(
    back?.from.ride(mine.id, mine.year, mine.engine),
    all.ride(mine.id, mine.year, mine.engine),
  )
  assert.equal(recallShown(car, at), null)
  keepShown(
    { list: '/a.json', packed: all.only(mine.id), drawn: { ...drawn, src: 'https://a.b/c' } },
    at,
  )
  assert.equal(recallShown(mine, at)?.drawn, undefined)
})

test('figures the page could not work with are left out', () => {
  const all = unpack(pack(everyModel, makes))
  const city = { ...car, id: 'honda-city', year: 2023, engine: null }
  const spoilt = (spoil: (packed: ReturnType<typeof all.only>) => void) => {
    const packed = structuredClone(all.only(city.id))
    spoil(packed)
    const at = browser()
    keepShown({ list: '/a.json', packed }, at)
    return recallShown(city, at)
  }
  assert.ok(spoilt(() => {}))
  // Counting up from here by one would never end.
  assert.equal(
    spoilt(({ models }) => {
      for (const shape of models[0]?.[6] ?? []) shape[0] = -1e20
    }),
    null,
  )
  assert.equal(
    spoilt(({ wears }) => {
      wears.fill([null as never])
    }),
    null,
  )
  assert.equal(
    spoilt(({ models }) => {
      if (models[0]) models[0][5] = null as never
    }),
    null,
  )
  assert.equal(
    spoilt(({ models }) => {
      for (const shape of models[0]?.[6] ?? [])
        for (const engine of shape[6]) engine[7] = 'length' as never
    }),
    null,
  )
  assert.equal(
    spoilt((packed) => {
      packed.makes = []
    }),
    null,
  )
})

test('every model can be kept', () => {
  const all = unpack(pack(everyModel, makes))
  for (const { model } of everyModel) {
    const at = browser()
    keepShown({ list: '/a.json', packed: all.only(model.id) }, at)
    assert.ok(recallShown({ ...car, id: model.id }, at), model.id)
  }
})

test('figures that are not as they were written are left out', () => {
  for (const bad of [
    '',
    'null',
    '[]',
    '{',
    '{"packed":{}}',
    '{"packed":{"models":[["proton-saga"]]}}',
  ]) {
    const items = { getItem: () => bad } as unknown as Storage
    assert.equal(
      recallShown(car, () => items),
      null,
      bad,
    )
  }
})
