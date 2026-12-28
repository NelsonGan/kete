import { budiPrice, priceHistory, pricesOn } from '@kete/shared'
import bundled from '../prices.json'

test('offline prices cover the first week of the national diesel quota', () => {
  const week = pricesOn(bundled, '2026-07-01')
  expect(week && budiPrice(week, 'diesel')).toBe(210)
  expect(week?.diesel_east).toBe(397)
})

test('a cached import missing July 1 keeps other corrections from the server', () => {
  const later = pricesOn(bundled, '2026-07-09')
  if (!later) throw new Error('Missing July 9')
  const prices = priceHistory(bundled, [{ ...later, ron97: 401 }])
  expect(pricesOn(prices, '2026-07-05')?.date).toBe('2026-07-01')
  expect(pricesOn(prices, '2026-07-09')?.ron97).toBe(401)
  expect(prices.length).toBe(bundled.length)
})
