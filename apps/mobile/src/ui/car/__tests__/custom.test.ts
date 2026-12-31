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
  expect(bike.style[1]).toBe(3)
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
  expect(dressed(bike, { spoiler: 'wing' })).toBe(bike)
})
