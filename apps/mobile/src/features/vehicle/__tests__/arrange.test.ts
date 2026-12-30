import type { Vehicle } from '@kete/shared'
import { arrange } from '../arrange'

const row = (id: string, sort: number) => ({ id, sort }) as Vehicle
const places = (rows: Vehicle[]) => rows.map((v) => [v.id, v.sort])

test('only the vehicles that moved are saved', () => {
  const all = [row('a', 0), row('b', 1), row('c', 2)]
  expect(places(arrange(all, ['b', 'a', 'c']))).toEqual([
    ['b', 0],
    ['a', 1],
  ])
  expect(arrange(all, ['a', 'b', 'c'])).toEqual([])
})

test('a motorcycle between two cars stays between them', () => {
  const all = [row('car', 0), row('bike', 1), row('van', 2)]
  expect(places(arrange(all, ['van', 'car']))).toEqual([
    ['van', 0],
    ['car', 2],
  ])
})

test('places that were shared or skipped are settled, and one since sold is ignored', () => {
  const all = [row('a', 1), row('b', 1), row('c', 4)]
  expect(places(arrange(all, ['c', 'gone', 'a', 'b']))).toEqual([
    ['c', 0],
    ['b', 2],
  ])
})
