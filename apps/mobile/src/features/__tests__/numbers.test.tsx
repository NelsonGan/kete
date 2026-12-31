import { act, type ReactElement } from 'react'
import { createRoot } from 'test-renderer'
import { track } from '@/lib/analytics'
import Pro from '../../../app/(app)/settings/pro'
import Loan from '../../../app/(app)/tools/loan'
import AddVehicle from '../../../app/(app)/vehicle/add'

const mockAdd = jest.fn()
let mockAccount: object | undefined = { pro: true, personalPro: false }
let mockFrom = 'scan'
let mockGarage: object | null = { id: '000000001w2betk59kc3x6', pro: false }
jest.mock('expo-router', () => ({
  useRouter: () => ({ dismissTo: jest.fn() }),
  useLocalSearchParams: () => ({ from: mockFrom }),
}))
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
jest.mock('@/theme', () => ({ useTheme: () => ({ color: {} }) }))
jest.mock('@/lib/dates', () => ({ today: () => '2026-12-29', longDate: String }))
const mockOfferNotice = jest.fn()
jest.mock('@/features/pro/offerNotice', () => ({ offerNotice: () => mockOfferNotice() }))
jest.mock('@/lib/phrases', () => ({ joinPhrases: (...parts: string[]) => parts.join(', ') }))
jest.mock('@/lib/haptics', () => ({ haptic: { warn: jest.fn() } }))
let mockWaits = false
jest.mock('@/lib/purchases', () => ({
  canSell: true,
  useWaiting: () => mockWaits,
  restore: async () => false,
}))
jest.mock('@/features/purchase', () => ({ useConfirmPurchase: () => jest.fn() }))
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }))
jest.mock('@/lib/errors', () => ({}))
jest.mock('@/lib/env', () => ({ env: {} }))
let mockStill = true
jest.mock('@/data/api', () => ({ sessionGuard: () => () => mockStill }))
jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: [{ identifier: 'plan', packageType: 'ANNUAL', product: {} }] }),
}))
jest.mock('@/data', () => ({
  useOwnGarage: () => mockGarage,
  useVehicles: () => [],
  useVehicle: () => null,
  usePeople: () => [],
  useSession: () => ({ user: { id: 'member' } }),
  useSync: () => jest.fn(),
  useAccount: () => ({ data: mockAccount }),
  useActions: () => ({ addVehicle: mockAdd }),
  useCurrentVehicle: () => [null, jest.fn()],
  useReference: () => ({ reference: jest.requireActual('@kete/data').reference }),
}))
jest.mock('../vehicle/details', () => ({
  GoesIn: 'GoesIn',
  goesFor: () => ['95', '97'],
  powerFor: () => 'petrol',
}))
jest.mock('../vehicle/ModelSheet', () => ({ ModelSheet: 'ModelSheet' }))
jest.mock('../vehicle/StyleEditor', () => ({ StyleEditor: 'StyleEditor' }))
jest.mock('../log/parts', () => ({ Refused: 'Refused' }))
jest.mock('../log/Paid', () => ({ PaidCard: 'PaidCard' }))
jest.mock('react-native/Libraries/Components/TextInput/TextInput', () => ({ default: 'TextInput' }))
jest.mock('expo-linking', () => ({}))
jest.mock('@/ui', () => ({
  plateInk: jest.fn(),
  plateFont: jest.fn(),
  useToast: () => jest.fn(),
  ...Object.fromEntries(
    'Button Card Chip ChipScroll Dial Divider Field Icon Money Notice PickField PlateBlank Press Progress Radio Row Rows Ruler Screen Section Segmented SpinArt Text Ticks Tile TopBar VehicleArt'
      .split(' ')
      .map((name) => [name, name]),
  ),
  Screen: ({ hero, children, footer }: Record<string, ReactElement>) =>
    jest.requireActual('react').createElement('Screen', null, hero, children, footer),
}))

async function screen(element: ReactElement) {
  const root = createRoot()
  await act(async () => root.render(element))
  return (type: string) => {
    const row = root.container.queryAll((n) =>
      type === 'Restore' ? n.props.children === 'pro.restore' : n.type === type,
    )[0]
    if (!row) throw new Error(`Missing ${type}`)
    return row.props
  }
}

test('changing the quoted rate keeps every repayment the same', async () => {
  const get = await screen(<Loan />)
  const money = get('Money').sen
  for (const kind of ['flat', 'effective', 'flat']) {
    await act(async () => (get('Segmented').onChange as (k: string) => void)(kind))
    expect(get('Money').sen).toBe(money)
  }
})

test('an impossible starting odometer is explained before the vehicle is queued', async () => {
  const get = await screen(<AddVehicle />)
  const enter = async (type: string, text: string) =>
    act(async () => (get(type).onChangeText as (v: string) => void)(text))
  const next = async () => act(async () => (get('Button').onPress as () => void)())
  await enter('TextInput', 'VJY4827')
  await enter('Field', '2000001')
  await next()
  expect(get('Refused').field).toBe('start_km')
  expect(mockAdd).not.toHaveBeenCalled()
  await enter('Field', '2000000')
  await next()
  await next()
  expect(mockAdd).toHaveBeenCalledWith(expect.objectContaining({ start_km: 2000000 }), null)
})

test('a shared allowance leaves buy and restore available', async () => {
  const get = await screen(<Pro />)
  expect(get('Button').title).toBe('pro.buy')
  expect(get('Restore').children).toBe('pro.restore')
})

test('the Pro screen is counted before the account answers, by what opened it', async () => {
  const account = mockAccount
  mockAccount = undefined
  jest.mocked(track).mockClear()
  const root = createRoot()
  await act(async () => root.render(<Pro />))
  mockAccount = account
  mockFrom = 'family'
  await act(async () => root.render(<Pro />))
  expect(jest.mocked(track).mock.calls).toEqual([['Pro Viewed', { pro: false, from: 'scan' }]])
  mockFrom = 'scan'
})

test('the Pro screen does not call somebody free before it knows', async () => {
  const [account, garage] = [mockAccount, mockGarage]
  mockAccount = undefined
  mockGarage = null
  jest.mocked(track).mockClear()
  await screen(<Pro />)
  mockAccount = account
  mockGarage = garage
  expect(jest.mocked(track).mock.calls).toEqual([['Pro Viewed', { from: 'scan' }]])
})

test.each([
  [true, [['Purchase Restored', { outcome: 'nothing' }]]],
  [false, []],
])('a restore is counted only for who asked for it: %s', async (still, calls) => {
  const root = createRoot()
  await act(async () => root.render(<Pro />))
  jest.mocked(track).mockClear()
  mockStill = still
  const [row] = root.container.queryAll((n) => n.props.children === 'pro.restore')
  const press = row?.parent
  if (!press) throw new Error('Missing restore')
  await act(async () => (press.props.onPress as () => void)())
  mockStill = true
  expect(jest.mocked(track).mock.calls).toEqual(calls)
})

test('a payment still to be made stays on the screen', async () => {
  mockWaits = true
  const get = await screen(<Pro />)
  expect(get('Notice').title).toBe('pro.pending')
  mockWaits = false
})

test('switching a low rate and dragging the ruler keep its origin fixed', async () => {
  const get = await screen(<Loan />)
  const min = get('Ruler').min
  const drag = async (tick: number) =>
    act(async () => (get('Ruler').onChange as (v: number) => void)(tick))
  await drag(5)
  await act(async () => (get('Segmented').onChange as (k: string) => void)('flat'))
  expect(get('Ruler').min).toBe(min)
  expect(get('Ruler').value).toBeGreaterThanOrEqual(min as number)
  for (const tick of [3, 4, 5, 6]) {
    await drag(tick)
    expect(get('Ruler').min).toBe(min)
    expect(get('Ruler').value).toBe(tick)
  }
})
