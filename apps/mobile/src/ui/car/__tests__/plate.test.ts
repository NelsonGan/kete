import { plateMesh } from '../plate'

const places = [
  { x: 1900, y: 380, lean: 20 },
  { x: -1880, y: 700, lean: -30 },
]
const spread = (mesh: Float32Array, axis: number): [number, number] => {
  const values: number[] = []
  for (let i = axis; i < mesh.length; i += 6) values.push(mesh[i] as number)
  return [Math.min(...values), Math.max(...values)]
}
test('a plate is worn front and back, no longer than the real thing', () => {
  const mesh = plateMesh({ text: 'vjy 4827' }, places)
  expect(mesh.length % 18).toBe(0)
  const [from, to] = spread(mesh, 2)
  expect(to - from > 300 && to - from <= 520).toBe(true)
  const [back, front] = spread(mesh, 0)
  expect(front > 1900 && front < 1920 && back < -1880 && back > -1900).toBe(true)
  const long = spread(plateMesh({ text: 'PUTRAJAYA 9999', ev: true }, places), 2)
  expect(long[1] - long[0] <= 520).toBe(true)
})
test('no text and nowhere to put it are both no plate', () => {
  expect(plateMesh({ text: ' ' }, places).length).toBe(0)
  expect(plateMesh({ text: 'VJY 4827' }, []).length).toBe(0)
})
