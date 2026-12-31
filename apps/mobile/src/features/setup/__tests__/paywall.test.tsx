jest.mock('react-native-nitro-modules', () => ({}))

import { act } from 'react'
import { createRoot } from 'test-renderer'
import { useFirstPaywall } from '../useFirstPaywall'

const mockPush = jest.fn()
const mockRouter = { push: mockPush }
const mock = {
  ready: false,
  invited: false,
  pro: false,
  shared: false,
  vehicle: {} as Record<string, object>,
}
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }))
jest.mock('@/lib/pending-join', () => ({
  cameByInvite: () => mock.invited,
  forgetInvited: jest.fn(),
}))
jest.mock('@/lib/errors', () => ({ reportError: jest.fn() }))
jest.mock('@/data', () => ({
  useSyncStatus: () => ({ ready: mock.ready }),
  useGarages: () =>
    mock.ready ? [{ pro: mock.pro }, ...(mock.shared ? [{ pro: false }] : [])] : [],
}))
jest.mock('@/data/garage', () => ({ useTablesNow: () => () => ({ vehicle: mock.vehicle }) }))

function Behind({ user }: { user: string }) {
  useFirstPaywall(user)
  return null
}

/** Opens the app, and has the server answer for the first time. */
let accounts = 0
async function arrive(state: Partial<typeof mock> = {}, user = `user ${++accounts}`) {
  mockPush.mockClear()
  Object.assign(
    mock,
    { ready: false, invited: false, pro: false, shared: false, vehicle: {} },
    state,
  )
  const root = createRoot()
  await act(async () => root.render(<Behind user={user} />))
  mock.ready = true
  await act(async () => root.render(<Behind user={user} />))
  await act(async () => root.render(<Behind user={user} />))
}

test('a new account is shown Kete Pro once', async () => {
  await arrive()
  expect(mockPush.mock.calls).toEqual([['/settings/pro?from=first']])
})

test('signing in again with no vehicle does not show it again', async () => {
  await arrive({}, 'same')
  expect(mockPush).toHaveBeenCalledTimes(1)
  await arrive({}, 'same')
  expect(mockPush).not.toHaveBeenCalled()
})

test.each([
  ['came by an invite', { invited: true }],
  ['has Pro already', { pro: true }],
  ['shares a garage already', { shared: true }],
  ['has vehicles already', { vehicle: { v: {} } }],
  ['was signed in before the app opened', { ready: true }],
])('somebody who %s is not', async (_, state) => {
  await arrive(state)
  expect(mockPush).not.toHaveBeenCalled()
})
