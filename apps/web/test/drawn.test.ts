import assert from 'node:assert/strict'
import { test } from 'node:test'
import { drawingChanges } from '../src/client/drawn.ts'

/** A drawing that arrives when it is told to. */
function slow() {
  let arrive = (_: string) => {}
  const drawing = new Promise<string>((resolve) => {
    arrive = resolve
  })
  return { arrive, drawing }
}

test('another paint while the car loads shares the drawing, and only the last paint wins', async () => {
  const change = drawingChanges<string>()
  const { arrive, drawing } = slow()
  const white = change('myvi', 'myvi white')
  const loading = white.load(() => drawing)
  const red = change('myvi', 'myvi red')
  const same = red.load(() => assert.fail('already loading'))
  arrive('drawing')
  assert.deepEqual(await Promise.all([loading, same]), ['drawing', 'drawing'])
  assert.equal(white.current(), false)
  assert.equal(red.current(), true)
})

test('a press and the focus it brings are one choice, so neither rules the other out', () => {
  const change = drawingChanges<string>()
  const press = change('myvi', 'myvi white')
  const focus = change('myvi', 'myvi white')
  assert.equal(press.current(), true)
  assert.equal(focus.current(), true)
})

test('going back to the first car rules out a late drawing and a late failure', async () => {
  const change = drawingChanges<string>()
  const { arrive, drawing } = slow()
  const first = change('myvi', 'myvi')
  const saga = change('saga', 'saga')
  const loading = saga.load(() => drawing)
  const axia = change('axia', 'axia')
  await assert.rejects(axia.load(() => Promise.reject(new Error('no drawing'))))
  const back = change('myvi', 'myvi')
  arrive('saga')
  assert.equal(await loading, 'saga')
  assert.deepEqual(
    [first, saga, axia, back].map((it) => it.current()),
    [false, false, false, true],
  )
})
