jest.mock('react-native-nitro-modules', () => ({}))

import { act } from 'react'
import { createRoot } from 'test-renderer'
import Dash from '../../../app/(app)/(tabs)'

const mockCar = { id: 'first', garage_id: 'g', plate: 'A' }
const mockOther = { ...mockCar, id: 'other' }
const mockGood = { ...mockCar, id: 'good' }
const mockQueue = [mockCar, mockOther].map((put) => ({
  table: 'vehicle',
  put,
  refused: 'vehicle_limit',
}))
let mockOnline = true
let mockRole = 'member'
jest.mock('expo-router', () => ({ useRouter: () => ({}) }))
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
jest.mock('@/lib/online', () => ({ useOnline: () => mockOnline }))
jest.mock('@/lib/dates', () => ({}))
jest.mock('@/data', () => ({
  useCurrentVehicle: () => [null, jest.fn()],
  useSyncStatus: () => ({ ready: mockOnline, failed: false, syncing: false }),
  useSync: () => jest.fn(),
  useVehicles: () => [mockCar, mockOther, mockGood],
  useGarages: () => [{ id: 'g', role: mockRole, pro: false }],
}))
jest.mock('@/data/garage', () => ({
  useRefusal: () => ({ pending: mockOnline ? mockQueue[0] : undefined, queue: mockQueue }),
  useWrite: () => jest.fn(),
}))
jest.mock('@/features/care/CareCard', () => ({}))
jest.mock('@/features/dash/cards', () => ({}))
jest.mock('@/features/dash/DialPanel', () => ({}))
jest.mock('@/features/insights/Insights', () => ({}))
jest.mock('@/features/log/parts', () => ({ VehicleSheet: 'VehicleSheet' }))
jest.mock('@/features/park/ParkedCard', () => ({}))
jest.mock('@/features/words', () => ({}))
jest.mock('@/ui', () =>
  Object.fromEntries(
    'Button Dial Loader Notice Screen Text TopBar VehicleArt'
      .split(' ')
      .map((name) => [name, name]),
  ),
)

async function render(online = true, role = 'member') {
  mockOnline = online
  mockRole = role
  const root = createRoot()
  await act(async () => root.render(<Dash />))
  return (type: string) => root.container.queryAll((n) => n.type === type).map((n) => n.props)
}

test('only an active vehicle that synced is offered for archiving', async () => {
  const nodes = await render()
  expect(nodes('VehicleSheet')[0]?.vehicles).toEqual([mockGood])
})
test('only the owner can buy more places for a full garage', async () => {
  const member = await render()
  expect(member('Button').map((b) => b.title)).not.toContain('pro.buy')
  const owner = await render(true, 'owner')
  expect(owner('Button').map((b) => b.title)).toContain('pro.buy')
})
test('offline before the first pull the dash offers a retry instead of an empty garage', async () => {
  const nodes = await render(false)
  expect(nodes('Button').map((b) => b.title)).toEqual(['retry'])
  expect(nodes('Notice')[0]?.title).toBe('sync.failed')
})
