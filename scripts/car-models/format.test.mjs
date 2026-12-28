import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { load } from '../../apps/mobile/src/ui/car/format.ts'

function asset(name, ext = 'kcar') {
  return readFileSync(new URL(`../../apps/mobile/assets/cars/${name}.${ext}`, import.meta.url))
}
for (const [name, length] of [
  ['myvi', 3895],
  ['vellfire', 4935],
  ['hilux', 5325],
]) {
  test(name, () => {
    const bytes = asset(name)
    const car = load(Uint8Array.from(bytes).buffer)
    assert.equal(car.kind, 'solid')
    assert.equal(car.length, length)
    assert.ok(car.wheels[0].x < 0 && car.wheels[1].x > 0)
    assert.ok(car.wheels.every((w) => w.y === w.radius && w.width > 0))
    assert.ok(bytes.length + asset(name, 'webp').length < 200000)
  })
}
test('cards need no axles', () => {
  const data = Uint8Array.from(asset('myvi'))
  data[5] = 1
  data.fill(0, 16, 32)
  assert.deepEqual(load(data.buffer).wheels, [])
})
test('bad headers, sizes and references fail before upload', () => {
  const data = Uint8Array.from(asset('myvi'))
  for (const i of [0, 4, 5, 6, 8, data.length - 1]) {
    const copy = data.slice()
    copy[i] = 255
    assert.throws(() => load(copy.buffer), /KCAR/)
  }
  for (const size of [0, 31, 32, data.length - 1])
    assert.throws(() => load(data.slice(0, size).buffer), /KCAR/)
})
