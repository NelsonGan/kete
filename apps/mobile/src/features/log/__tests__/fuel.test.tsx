import { act, type ReactElement } from 'react'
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
    prices: [
      { date: '2026-12-01', ron95: 337, ron95_budi: 199, ron97: 370 },
      { date: '2025-09-18', ron95: 205, ron95_budi: 205, ron97: 320 },
    ],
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
const mockTarget = jest.fn()
const mockBuild = jest.fn()
jest.mock('../useLogForm', () => ({
  useLogTarget: () => mockTarget(),
  useLogForm: () => {
    const driver = {
      id: 'driver',
      budi: true,
      quota_ml: 300000,
      balance_at: null,
      balance_ml: null,
    }
    const [person, setPerson] = jest.requireActual('react').useState(driver)
    const [at, setAt] = jest.requireActual('react').useState(Date.UTC(2026, 11, 2))
    return {
      at,
      setAt,
      people: [driver],
      person,
      setPerson,
      odo: { source: null },
      summary: { kmPerL: { value: 12 } },
      build: mockBuild,
      refused: () => null,
    }
  },
}))
jest.mock('@/ui', () => ({
  ...jest.requireActual('@/ui/typing'),
  gradeLook: () => ({}),
  ...Object.fromEntries(
    'Button Card Chip Grade Icon Keypad Notice Press PumpPanel PumpRow Row Rows Ruler Screen TankGauge Text Toggle'
      .split(' ')
      .map((name) => [name, name]),
  ),
}))

async function pump(
  existing?: {
    amount_sen: number
    litres_ml: number
    full?: boolean
    level_after?: number
    worked_out?: 'amount' | 'litres'
    budi_ml?: number
    price_sen?: number
  },
  kind = 'car',
  tank_ml: number | null = 36000,
) {
  mockTarget.mockReturnValue({
    vehicle: { id: 'v', kind, grade: '95', tank_ml },
    existing: existing && {
      id: 'fill',
      kind: 'fuel',
      vehicle_id: 'v',
      person_id: 'driver',
      at: Date.UTC(2026, 11, 2),
      amount_sen: existing.amount_sen,
      detail: {
        grade: '95',
        litres_ml: existing.litres_ml,
        full: existing.full,
        level_after: existing.level_after,
        worked_out: existing.worked_out,
        budi_ml: existing.budi_ml ?? existing.litres_ml,
        price_sen: existing.price_sen ?? 199,
        market_sen: 337,
      },
    },
    draft: {},
  })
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
  return { row, type, root }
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

const receipt = { amount_sen: 5000, litres_ml: 25130 }

test.each(['Chip', 'Ruler'])(
  'choosing RM60 with the %s recalculates an edited fill',
  async (control) => {
    const { row } = await pump(receipt)
    await act(async () => {
      if (control === 'Chip') (row('Chip', 2).onPress as () => void)()
      else (row('Ruler').onChange as (rm: number) => void)(60)
    })
    expect(row('PumpRow', 1).value).toBe('30.15')
    expect(row('PumpRow', 2).value).toBe('1.99')
    expect(row('Chip', 2).on).toBe(true)
  },
)

test('a motorcycle amount tile recalculates litres and stays selected', async () => {
  const { row } = await pump({ amount_sen: 500, litres_ml: 2510 }, 'motorcycle')
  await act(async () => (row('Press', 1).onPress as () => void)())
  expect(row('PumpRow', 1).value).toBe('4.02')
  expect(row('Press', 1).accessibilityState).toEqual({ selected: true })
})

test('accepting the RM50 correction clears the extra tankfuls', async () => {
  const { row, root } = await pump({ amount_sen: 50000, litres_ml: 251260 })
  const correction = row('Notice').end as ReactElement<{ onPress: () => void }>
  await act(async () => correction.props.onPress())
  expect(row('PumpRow', 1).value).toBe('25.13')
  expect(row('PumpRow', 2).value).toBe('1.99')
  expect(root.container.queryAll((n) => n.props.title === 'log.tanks')).toHaveLength(0)
})

const saved = () =>
  mockBuild.mock.lastCall?.[1] as { full: boolean; level_after?: number; worked_out?: string }

test('how full the tank is is asked only when it was not filled up, and can be left out', async () => {
  const { row, root } = await pump(receipt)
  const toggle = (on: boolean) =>
    act(async () =>
      (row('Row').end as ReactElement<{ onChange: (on: boolean) => void }>).props.onChange(on),
    )
  const gauges = () => root.container.queryAll((n) => n.type === 'TankGauge')
  expect(gauges()).toHaveLength(0)
  await toggle(false)
  expect(gauges()).toHaveLength(1)
  expect(row('TankGauge').value).toBeNull()
  expect(saved()).not.toHaveProperty('level_after')
  await act(async () => (row('TankGauge').onChange as (n: number) => void)(7))
  expect(saved()).toMatchObject({ full: false, level_after: 88 })
  await toggle(true)
  expect(saved()).not.toHaveProperty('level_after')
})

test('the tank cannot hold less than was just pumped', async () => {
  // 25.13 L of 36 is past five eighths.
  const { row } = await pump({ ...receipt, full: false, level_after: 25 })
  expect(row('TankGauge')).toMatchObject({ value: 6, least: 6 })
  expect(saved().level_after).toBe(75)
})

test('a tank of unknown size is not asked about', async () => {
  const { root } = await pump({ ...receipt, full: false }, 'car', null)
  expect(root.container.queryAll((n) => n.type === 'TankGauge')).toHaveLength(0)
})

test('a level from elsewhere stays on the gauge, which has no empty or full', async () => {
  const small = { amount_sen: 200, litres_ml: 1000, full: false }
  expect((await pump({ ...small, level_after: 0 })).row('TankGauge').value).toBe(1)
  expect((await pump({ ...small, level_after: 100 })).row('TankGauge').value).toBe(7)
  expect((await pump({ ...small, litres_ml: 0 })).row('TankGauge').least).toBe(1)
})

type Form = Awaited<ReturnType<typeof pump>>
const shown = ({ row }: Form) => [0, 1, 2].map((i) => row('PumpRow', i).value)
const choose = ({ row }: Form, person: unknown) =>
  act(async () => (row('PersonRow').onChange as (p: unknown) => void)(person))

test('changing the MyKad on a saved fill works out only what was worked out before', async () => {
  const litres = await pump({ ...receipt, worked_out: 'litres' })
  expect(shown(litres)).toEqual(['50.00', '25.13', '1.99'])
  await choose(litres, null)
  expect(shown(litres)).toEqual(['50.00', '14.84', '3.37'])
  expect(saved()).toMatchObject({ budi_ml: 0, worked_out: 'litres' })

  const amount = await pump({ amount_sen: 5970, litres_ml: 30000, worked_out: 'amount' })
  await choose(amount, null)
  expect(shown(amount)).toEqual(['101.10', '30.00', '3.37'])
  expect(saved()).toMatchObject({ worked_out: 'amount' })

  const both = await pump(receipt)
  await choose(both, null)
  expect(shown(both)).toEqual(['50.00', '25.13', '1.99'])
  expect(saved()).not.toHaveProperty('worked_out')
})

test('choosing the MyKad again puts a saved fill back on the BUDI price', async () => {
  const form = await pump({ ...receipt, worked_out: 'litres' })
  const driver = form.row('PersonRow').value
  await choose(form, null)
  await choose(form, driver)
  expect(shown(form)).toEqual(['50.00', '25.13', '1.99'])
  expect(saved()).toMatchObject({ budi_ml: 25130 })
})

test('opening a saved fill, or choosing the same MyKad, leaves its figures alone', async () => {
  const form = await pump({ amount_sen: 5000, litres_ml: 25000, worked_out: 'litres' })
  await choose(form, form.row('PersonRow').value)
  expect(shown(form)).toEqual(['50.00', '25.00', '1.99'])
  expect(saved()).toMatchObject({ worked_out: 'litres' })
})

test('typing over a saved figure works out the other, unless both are typed', async () => {
  const form = await pump({ ...receipt, worked_out: 'litres' })
  await form.type(0, '60')
  expect(form.row('PumpRow', 1).value).toBe('30.15')
  expect(saved()).toMatchObject({ worked_out: 'litres' })
  await form.type(1, '28')
  expect(form.row('PumpRow', 0).value).toBe('60.00')
  expect(saved()).not.toHaveProperty('worked_out')
})

test.each([
  { amount_sen: 5000, litres_ml: 14960, budi_ml: 300 },
  { amount_sen: 5000, litres_ml: 24990, budi_ml: 24800 },
])('saving a fill again keeps its $budi_ml ml of quota', async (fill) => {
  const { row } = await pump({ ...fill, price_sen: 199, worked_out: 'litres' })
  const toggle = row('Row').end as ReactElement<{ onChange: (on: boolean) => void }>
  await act(async () => toggle.props.onChange(false))
  expect(saved()).toMatchObject({ budi_ml: fill.budi_ml, price_sen: 199, full: false })
})

test('moving a saved fill to another day takes that day’s price, and the same day keeps it', async () => {
  const form = await pump({ ...receipt, worked_out: 'litres' })
  const move = (at: number) =>
    act(async () => (form.row('WhenRow').onChange as (at: number) => void)(at))
  await move(Date.UTC(2026, 11, 2, 3))
  expect(shown(form)).toEqual(['50.00', '25.13', '1.99'])
  await move(Date.UTC(2025, 8, 20))
  expect(shown(form)).toEqual(['50.00', '24.39', '2.05'])
  expect(saved()).toMatchObject({ budi_ml: 0, worked_out: 'litres' })
})

const titles = ({ root }: Form) =>
  root.container.queryAll((n) => n.type === 'Notice').map((n) => n.props.title)

test('a pump that shows the market price is saved at the BUDI price, unless No BUDI is chosen', async () => {
  const form = await pump()
  await form.type(0, '73.80')
  await form.type(1, '21.90')
  await act(async () => (form.row('PumpRow', 1).onPress as () => void)())
  expect(shown(form)).toEqual(['43.58', '21.90', '1.99'])
  expect(titles(form)).toEqual(['log.subsidyOff'])
  expect(saved()).toMatchObject({ budi_ml: 21900, worked_out: 'amount' })
  await choose(form, null)
  expect(shown(form)).toEqual(['73.80', '21.90', '3.37'])
  expect(titles(form)).toEqual([])
})

test('a fill saved at the pump’s market price is put right when opened', async () => {
  const fill = { amount_sen: 7380, litres_ml: 21900, budi_ml: 0, price_sen: 337 }
  const form = await pump(fill)
  expect(shown(form)).toEqual(['43.58', '21.90', '1.99'])
  expect(titles(form)).toEqual(['log.subsidyOff'])
  // Litres worked out at the market price were never a reading of the pump.
  const chosen = await pump({ ...fill, worked_out: 'litres' })
  expect(shown(chosen)).toEqual(['73.80', '21.90', '3.37'])
  expect(titles(chosen)).toEqual([])
})

test('correcting the litres, day or grade of a meter reading lets go of the amount it showed', async () => {
  const fill = { amount_sen: 7380, litres_ml: 21900, budi_ml: 0, price_sen: 337 }
  const litres = await pump(fill)
  await litres.type(1, '24.90')
  await act(async () => (litres.row('PumpRow', 1).onPress as () => void)())
  expect(shown(litres)).toEqual(['49.55', '24.90', '1.99'])
  expect(titles(litres)).toEqual([])

  const day = await pump(fill)
  await act(async () =>
    (day.row('WhenRow').onChange as (at: number) => void)(Date.UTC(2025, 8, 20)),
  )
  expect(shown(day)).toEqual(['44.90', '21.90', '2.05'])

  const grade = await pump(fill)
  await act(async () => (grade.row('Press', 1).onPress as () => void)())
  expect(shown(grade)).toEqual(['81.03', '21.90', '3.70'])
})
