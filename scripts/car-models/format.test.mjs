import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { load } from '../../apps/mobile/src/ui/car/format.ts'

// A fresh checkout has no generated drawings. Keep format coverage independent
// of the local build cache and additionally check every drawing when available.
function fixture(kind = 0) {
  const bytes = new Uint8Array(32 + 3 * 16 + 6)
  bytes.set([75, 67, 65, 82, 1, kind])
  const data = new DataView(bytes.buffer)
  const fields = [3, 3, 4000, 1500, 1700]
  if (!kind) fields.push(650, 300, 300, 180, 3400, 300, 300, 180)
  for (const [i, field] of fields.entries()) data.setUint16(6 + i * 2, field, true)
  bytes.set([0, 0, 1, 0, 2, 0], 80)
  return bytes
}
test('reads the header and indices with millimetre axle positions', () => {
  const car = load(fixture().buffer)
  assert.equal(car.kind, 'solid')
  assert.deepEqual([car.length, car.height, car.width], [4000, 1500, 1700])
  assert.deepEqual(
    car.wheels.map((w) => w.x),
    [-1350, 1400],
  )
  assert.deepEqual([...car.indices], [0, 1, 2])
})
test('cards need no axles', () => {
  assert.deepEqual(load(fixture(1).buffer).wheels, [])
})
test('bad headers, sizes and references fail before upload', () => {
  const data = fixture()
  for (const i of [0, 4, 5, 6, 8, data.length - 1]) {
    const copy = data.slice()
    copy[i] = 255
    assert.throws(() => load(copy.buffer), /KCAR/)
  }
  for (const size of [0, 31, 32, data.length - 1])
    assert.throws(() => load(data.slice(0, size).buffer), /KCAR/)
})
const root = new URL('../../.car-models/', import.meta.url)
const index = new URL('index.json', root)
if (existsSync(index)) {
  for (const { look, kind, bytes, version } of JSON.parse(readFileSync(index, 'utf8'))) {
    test(look, () => {
      const mesh = readFileSync(new URL(`out/${look}.kcar`, root))
      const atlas = readFileSync(new URL(`out/${look}.webp`, root))
      assert.equal(mesh.length + atlas.length, bytes)
      assert.ok(bytes < 260000)
      assert.equal(createHash('sha256').update(mesh).update(atlas).digest('hex'), version)
      const car = load(Uint8Array.from(mesh).buffer)
      assert.equal(car.kind, kind)
      if (kind === 'solid') {
        assert.ok(car.wheels[0].x < 0 && car.wheels[1].x > 0)
        assert.ok(car.wheels.every((w) => w.y === w.radius && w.width > 0))
      }
    })
  }
}
