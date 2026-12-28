import { act } from 'react'
import { createRoot } from 'test-renderer'
import FuelRoute from '../../../../app/(app)/log/fuel'

jest.mock('expo-router', () => ({ useRouter: () => ({}) }))
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
jest.mock('@/lib/online', () => ({ useOnline: () => true }))
jest.mock('@/data', () => ({
  useEntries: () => [],
  useTable: () => ({}),
  useReference: () => ({
    reference: { budi95: { quota: [] } },
    prices: [{ date: '2026-12-01', ron95: 337, ron95_budi: 199, ron97: 370 }],
  }),
}))
jest.mock('@/features/NoVehicle', () => ({}))
jest.mock('../FormBar', () => ({ FormBar: 'FormBar' }))
jest.mock('../PersonRow', () => ({ PersonRow: 'PersonRow' }))
jest.mock('../parts', () => ({
  OdometerRow: 'OdometerRow',
  PhotoRow: 'PhotoRow',
  PlaceRow: 'PlaceRow',
  Refused: 'Refused',
  WhenRow: 'WhenRow',
}))
jest.mock('../useFinish', () => ({ useFinish: () => jest.fn() }))
jest.mock('../useLogForm', () => ({
  useLogTarget: () => ({ vehicle: { id: 'car', kind: 'car', grade: '95' }, draft: {} }),
  useLogForm: () => {
    const driver = {
      id: 'driver',
      budi: true,
      quota_ml: 300000,
      balance_at: null,
      balance_ml: null,
    }
    const [person, setPerson] = jest.requireActual('react').useState(driver)
    return {
      at: Date.UTC(2026, 11, 2),
      people: [driver],
      person,
      setPerson,
      odo: { source: null },
      summary: { kmPerL: { value: 12 } },
      build: jest.fn(),
      refused: () => null,
    }
  },
}))
jest.mock('@/ui', () => ({
  ...jest.requireActual('@/ui/typing'),
  gradeLook: () => ({}),
  ...Object.fromEntries(
    'Button Card Chip Grade Icon Keypad Notice Press PumpPanel PumpRow Row Rows Ruler Screen Text Toggle'
      .split(' ')
      .map((name) => [name, name]),
  ),
}))

async function pump() {
  const root = createRoot()
  await act(async () => root.render(<FuelRoute />))
  const row = (type: string, index = 0) => {
    const found = root.container.queryAll((n) => n.type === type)[index]
    if (!found) throw new Error(`Missing ${type}`)
    return found.props
  }
  const type = async (index: number, digits: string) => {
    await act(async () => (row('PumpRow', index).onPress as () => void)())
    for (const key of digits)
      await act(async () => (row('Keypad').onKey as (k: string) => void)(key))
  }
  return { row, type }
}

test.each([true, false])('both receipt figures survive, amount first = %s', async (amountFirst) => {
  const { type, row } = await pump()
  const amount = () => type(0, '60')
  const litres = () => type(1, '28')
  if (amountFirst) {
    await amount()
    await litres()
  } else {
    await litres()
    await amount()
  }
  expect(Number(row('PumpRow', 0).value)).toBe(60)
  expect(Number(row('PumpRow', 1).value)).toBe(28)
})

test('a single driver can choose no subsidy and pay market price', async () => {
  const { row } = await pump()
  expect(row('PersonRow')).toBeDefined()
  await act(async () => (row('PersonRow').onChange as (p: null) => void)(null))
  expect(row('PumpRow', 2).value).toBe('3.37')
})

test('litres alone replace the suggested amount, and clearing a correction restores the estimate', async () => {
  const { type, row } = await pump()
  await type(1, '28')
  expect(row('PumpRow', 0).value).toBe('55.72')
  await type(0, '60')
  await act(async () => (row('Keypad').onKey as (k: string) => void)('back'))
  await act(async () => (row('Keypad').onKey as (k: string) => void)('back'))
  await act(async () => (row('PumpRow').onPress as () => void)())
  expect(row('PumpRow', 0).value).toBe('55.72')
})
