import { act } from 'react'
import { createRoot } from 'test-renderer'
import { useFirstPaywall } from '../useFirstPaywall'

const mockPush = jest.fn()
const mockRouter = { push: mockPush }
const mock = { ready: false, invited: false, pro: false, vehicle: {} as Record<string, object> }
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }))
jest.mock('@/lib/pending-join', () => ({ joinWaiting: () => mock.invited }))
jest.mock('@/data', () => ({
  useSyncStatus: () => ({ ready: mock.ready }),
  useOwnGarage: () => (mock.ready ? { id: 'g', pro: mock.pro } : null),
}))
jest.mock('@/data/garage', () => ({ useTablesNow: () => () => ({ vehicle: mock.vehicle }) }))

function Behind() {
  useFirstPaywall()
  return null
}

/** Opens the app, and has the server answer for the first time. */
async function arrive(state: Partial<typeof mock> = {}) {
  mockPush.mockClear()
  Object.assign(mock, { ready: false, invited: false, pro: false, vehicle: {} }, state)
  const root = createRoot()
  await act(async () => root.render(<Behind />))
  mock.ready = true
  await act(async () => root.render(<Behind />))
  await act(async () => root.render(<Behind />))
}

test('a new account is shown Kete Pro once', async () => {
  await arrive()
  expect(mockPush.mock.calls).toEqual([['/settings/pro']])
})

test.each([
  ['came by an invite', { invited: true }],
  ['has Pro already', { pro: true }],
  ['has vehicles already', { vehicle: { v: {} } }],
  ['was signed in before the app opened', { ready: true }],
])('somebody who %s is not', async (_, state) => {
  await arrive(state)
  expect(mockPush).not.toHaveBeenCalled()
})
