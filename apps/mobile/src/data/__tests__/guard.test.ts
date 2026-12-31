import { sessionGuard, setToken } from '../api'

jest.mock('@/lib/env', () => ({ env: {} }))

test('an answer that comes late belongs only to who asked', () => {
  setToken('one')
  const still = sessionGuard()
  expect(still()).toBe(true)
  setToken(null)
  expect(still()).toBe(false)
  expect(sessionGuard()()).toBe(false)
  setToken('two')
  expect(still()).toBe(false)
  setToken(null)
})
