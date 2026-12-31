import { customise, customKey, PAINTS } from '@kete/shared'
import {
  against,
  BIKE_LOOKS,
  changesOf,
  LOOKS,
  lookOf,
  only,
  partsOf,
  shotOf,
  shuffle,
} from '../choices'

test('a stripe shows on every paint', () => {
  expect(against(PAINTS.white)).toBe('#22262C')
  expect(against(PAINTS.yellow)).toBe('#22262C')
  expect(against(PAINTS.black)).toBe('#F4F4F2')
  expect(against(PAINTS.blue)).toBe('#F4F4F2')
})
test('every look changes something, and no two are the same', () => {
  for (const paint of Object.values(PAINTS)) {
    const cars = LOOKS.map((look) => customKey(lookOf(look, { kind: 'car', paint })))
    const bikes = BIKE_LOOKS.map((look) => customKey(lookOf(look, { kind: 'motorcycle', paint })))
    for (const keys of [cars, bikes]) {
      expect(keys).not.toContain('')
      expect(new Set(keys).size).toBe(keys.length)
    }
  }
})
test('a part with no place on the vehicle is left out of a look', () => {
  const track = lookOf('track', { kind: 'car', paint: PAINTS.red })
  expect(only(track, () => true)).toEqual(track)
  expect(only(track, () => false)).not.toHaveProperty('spoiler')
})
test('a motorcycle is never offered what only a car has', () => {
  expect(partsOf('motorcycle')).toEqual(['looks', 'paint', 'wheels', 'extras'])
  let seed = 3
  const random = () => {
    seed = (seed * 16_807) % 2_147_483_647
    return seed / 2_147_483_647
  }
  for (let i = 0; i < 200; i += 1) {
    const bike = shuffle({ kind: 'motorcycle', paint: PAINTS.red }, random)
    for (const key of ['wheel', 'roof', 'stripe', 'tint', 'stance', 'spoiler', 'brake'])
      expect(bike).not.toHaveProperty(key)
    const car = shuffle({ kind: 'car', paint: PAINTS.red }, random)
    expect(customise(null, car)).toEqual(car)
    expect(['topbox', 'basket']).not.toContain(car.carrier)
  }
})
test('the wheel being chosen is the one looked at', () => {
  const wheels = [-1, 1].map((x) => ({ x: x * 1250, y: 300, radius: 300, width: 180 }))
  const shot = shotOf('wheels', { kind: 'solid', width: 1735, wheels })
  expect(shot.at).toEqual([1250, 490, 867.5])
  expect(shot.zoom).toBeGreaterThan(2)
  expect(shotOf('extras', { kind: 'solid', width: 1735, wheels }, 'wing').turn).toBeLessThan(-90)
})
test('a look can be tried by everybody and kept with Pro', () => {
  const stock = { paint: PAINTS.red, custom: null }
  const meshed = { paint: PAINTS.red, custom: { wheel: 'mesh' } }
  expect(changesOf(stock, meshed, false).locked).toBe(true)
  expect(changesOf(stock, meshed, true)).toEqual({
    repainted: false,
    restyled: true,
    locked: false,
  })
  // Free: another colour, a look that is on already, and taking it off.
  expect(changesOf(stock, { ...stock, paint: PAINTS.blue }, false).locked).toBe(false)
  expect(changesOf(meshed, { ...meshed, paint: PAINTS.blue }, false)).toEqual({
    repainted: true,
    restyled: false,
    locked: false,
  })
  expect(changesOf(meshed, stock, false)).toMatchObject({ restyled: true, locked: false })
  expect(changesOf(meshed, { ...stock, custom: { wheel: 'five' } }, false).locked).toBe(true)
})
