import type { Entry, FillFigure } from '@kete/shared'
import { act } from 'react'
import { createRoot } from 'test-renderer'
import { EntryRow } from '../EntryRow'

const mockEntry = jest.fn()
beforeEach(() => mockEntry.mockReturnValue({ title: 'Shell', detail: null }))

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, words?: { by?: string }) => [key, words?.by].filter(Boolean).join(' '),
  }),
}))
jest.mock('@/features/words', () => ({
  useWords: () => ({ entry: mockEntry }),
}))
jest.mock('@/lib/dates', () => ({ listDate: () => 'Thu 24' }))
jest.mock('@/lib/phrases', () => ({ joinPhrases: (...parts: string[]) => parts.join(', ') }))
jest.mock('@/theme', () => ({ useTheme: () => ({ color: {} }) }))
jest.mock('@/ui', () =>
  Object.fromEntries(
    ['Icon', 'Press', 'RowAmount', 'Text', 'Tile', 'UseTag'].map((name) => [name, name]),
  ),
)

const fill = {
  id: 'a',
  kind: 'fuel',
  at: Date.parse('2026-12-24T08:20:00+08:00'),
  amount_sen: 5578,
  detail: { litres_ml: 28_030, grade: '95', full: true },
} as unknown as Entry
const figure: FillFigure = {
  entryId: 'a',
  at: fill.at,
  km: 398,
  value: 14.2,
  by: 1.2,
  mark: 'better',
  estimated: false,
  best: false,
}

async function row(props: Partial<Parameters<typeof EntryRow>[0]>) {
  const root = createRoot()
  await act(async () =>
    root.render(
      <EntryRow
        entry={fill}
        km={42_186}
        guessed={false}
        figure={figure}
        unit="km/L"
        note={null}
        warn={false}
        fills={false}
        onPress={jest.fn()}
        {...props}
      />,
    ),
  )
  const all = (type: string) => root.container.queryAll((n) => n.type === type).map((n) => n.props)
  return { all, said: all('Press')[0]?.accessibilityLabel as string }
}

test('a fill among everything shows its figure, not only its litres', async () => {
  const { all } = await row({})
  expect(all('UseTag')).toMatchObject([{ title: '14.2 km/L', mark: 'better' }])
  expect(all('Text').map((p) => p.children)).toContain('28.03 L')
})

test('a fill among fills shows how far it is from the average', async () => {
  const { all, said } = await row({ fills: true })
  expect(all('Text').map((p) => p.children)).toEqual(expect.arrayContaining(['14.2', 'km/L']))
  expect(all('UseTag')).toMatchObject([{ title: '+1.2' }])
  // Colour and an arrow say nothing to a screen reader.
  expect(said).toContain('14.2 km/L, 398 km, logbook.above 1.2')
})

test('a worse fill is written with a minus sign', async () => {
  const { all, said } = await row({ fills: true, figure: { ...figure, by: -0.9, mark: 'worse' } })
  expect(all('UseTag')).toMatchObject([{ title: '−0.9', mark: 'worse' }])
  expect(said).toContain('logbook.below 0.9')
})

test('an estimate is written and said as one, with no colour', async () => {
  const rough: FillFigure = { ...figure, by: 0, mark: 'usual', estimated: true }
  const among = await row({ figure: rough })
  expect(among.all('UseTag')).toMatchObject([{ title: '~14.2 km/L', mark: 'usual' }])
  const { all, said } = await row({ fills: true, figure: rough })
  expect(all('Text').map((p) => p.children)).toContain('~14.2')
  expect(all('UseTag')).toHaveLength(0)
  expect(said).toContain('about 14.2 km/L')
})

test('a fill with no figure says why', async () => {
  const { all, said } = await row({ fills: true, figure: null, note: 'logbook.notFull' })
  expect(all('Text').map((p) => p.children)).not.toContain('km/L')
  expect(all('Text').map((p) => p.children)).toContain('logbook.notFull')
  expect(said).toContain('logbook.notFull')
})

test('a toll with no name is not called a toll twice', async () => {
  const toll = { ...fill, kind: 'toll', detail: {} } as unknown as Entry
  mockEntry.mockReturnValue({ title: 'Toll', detail: 'Toll' })
  const { all, said } = await row({ entry: toll, figure: null })
  expect(all('Text').filter((p) => p.children === 'Toll')).toHaveLength(1)
  expect(said).toBe('Toll, 55.78, Thu 24')
})

test('a charge names the kind of charger only beside the name of a place', async () => {
  const charge = {
    ...fill,
    kind: 'charge',
    place_name: null,
    detail: { energy_wh: 43_400, place: 'home' },
  } as unknown as Entry
  mockEntry.mockReturnValue({ title: 'Home', detail: null })
  expect((await row({ entry: charge, figure: null })).said).toContain('Home, 43.4 kWh, 55.78')
  const named = { ...charge, place_name: 'Gentari' } as Entry
  expect((await row({ entry: named, figure: null })).said).toContain('43.4 kWh, places.home')
})
