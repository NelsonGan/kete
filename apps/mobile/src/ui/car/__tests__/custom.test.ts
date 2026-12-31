import { dressed, fits, settings, stance } from '../custom'
import type { Geometry } from '../format'

const wheels = [-1250, 1250].map((x) => ({ x, y: 300, radius: 300, width: 180 }))
const model = (kind: Geometry['kind']): Geometry => ({
  kind,
  length: 3900,
  height: 1500,
  width: 1735,
  wheels,
  plates: [],
  vertices: new Uint8Array(16),
  indices: new Uint16Array(3),
})

test('a word or a colour this version does not know changes nothing', () => {
  const stock = settings({}, model('solid'))
  expect(settings({ wheel: 'hologram', finish: 'lava', roof: 'sky' }, model('solid'))).toEqual(
    stock,
  )
  expect(stance(model('solid'), { stance: 'orbit', carrier: 'constructor' })).toEqual({
    drop: 0,
    height: 1500,
    length: 3900,
  })
})
test('nor does a word that every object has', () => {
  for (const word of ['constructor', 'toString', '__proto__']) {
    const custom = { wheel: word, finish: word, stripe: word, tint: word, spoiler: word }
    expect(settings(custom, model('solid'))).toEqual(settings({}, model('solid')))
    expect(stance(model('solid'), { ...custom, stance: word }).height).toBe(1500)
  }
})
test('a new wheel is polished alloy until it is given a colour', () => {
  expect(settings({ wheel: 'mesh' }, model('solid')).rims[3]).toBe(1)
  expect(settings({ wheel: 'mesh', rim: '#FF0000' }, model('solid')).rims).toEqual([1, 0, 0, 1])
  expect(settings({}, model('solid')).rims[3]).toBe(0)
})
test('a motorcycle takes a rim colour and a finish, and nothing made for a car', () => {
  const bike = settings(
    {
      wheel: 'mesh',
      roof: '#FF0000',
      stripe: 'twin',
      tint: 'blue',
      rim: '#00FF00',
      finish: 'matte',
    },
    model('cycle'),
  )
  expect([bike.roofing[3], bike.striping[3], bike.glass[3], bike.style[0]]).toEqual([0, 0, 0, 0])
  expect(bike.rims).toEqual([0, 1, 0, 1])
  expect(bike.finish).toEqual([0, 0, 1, 0])
  expect(stance(model('cycle'), { stance: 'high' }).drop).toBe(0)
})
test('only a raised body needs more room over it', () => {
  expect(stance(model('solid'), { stance: 'high' }).height).toBeGreaterThan(1500)
  const low = stance(model('solid'), { stance: 'low' })
  expect(low.height).toBe(1500)
  expect(low.drop).toBeLessThan(0)
})
test('a part that does not fit leaves the vehicle as it was', () => {
  const bike = model('cycle')
  expect(fits(bike, 'wing')).toBe(false)
  expect(dressed(bike, { spoiler: 'wing' }).indices).toEqual(bike.indices)
})
test('the wheels of a car are drawn last, and nothing is lost', () => {
  const vertices = new Uint8Array(9 * 16)
  for (const i of [3, 4, 5]) vertices[i * 16 + 9] = 1
  const car = { ...model('solid'), vertices, indices: new Uint16Array([0, 1, 2, 3, 4, 5, 6, 7, 8]) }
  const { indices, body } = dressed(car, { wheel: 'five' })
  expect([...indices]).toEqual([0, 1, 2, 6, 7, 8, 3, 4, 5])
  expect(body).toBe(6)
  expect(dressed(car, null)).toMatchObject({ indices: car.indices, body: 9 })
})
