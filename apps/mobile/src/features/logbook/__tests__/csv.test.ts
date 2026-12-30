import type { Entry, Vehicle } from '@kete/shared'
import { ms } from '@/i18n/ms'
import { entriesCsv } from '../csv'

const entry = (extra: Partial<Entry>) =>
  ({
    vehicle_id: 'v',
    kind: 'fuel',
    at: Date.UTC(2026, 11, 28, 1, 41),
    amount_sen: 6_000,
    odo_km: 58_630,
    odo_source: 'typed',
    place_name: 'Petronas, Jalan Maarof',
    note: null,
    detail: { litres_ml: 30_150 },
    ...extra,
  }) as unknown as Entry
const cars = new Map([
  ['v', { id: 'v', plate: 'VJY 4827', kind: 'car', power: 'petrol', tank_ml: 36_000 } as Vehicle],
])
const lines = (entries: Entry[]) =>
  entriesCsv(
    entries,
    cars,
    () => 'Fill',
    (key) => ms.csv[key],
  )
    .trim()
    .split('\r\n')

test('one line for each entry, oldest first, in Malaysian time', () => {
  const [, first, second] = lines([entry({}), entry({ at: Date.UTC(2026, 0, 1) })])
  expect(first?.startsWith('2026-01-01,08:00')).toBe(true)
  expect(second).toBe(
    '2026-12-28,09:41,VJY 4827,fuel,Fill,60.00,30.15,,58630,,"Petronas, Jalan Maarof",,,,,,',
  )
})

test('the headings and the guess are in the language of the app', () => {
  const [head, row] = lines([entry({ odo_source: 'guess' })])
  expect(head).toContain(ms.csv.guessed)
  expect(row).toContain(`,58630,${ms.csv.yes},`)
})

test('a work trip has its distance and claim in columns of their own', () => {
  const work = entry({
    kind: 'work',
    amount_sen: 0,
    detail: { km: 42, rate_sen: 80, extras_sen: 460 },
  } as Partial<Entry>)
  expect(lines([work])[1]?.endsWith(',42,38.20,,,')).toBe(true)
})

test('a note cannot run as a formula when somebody opens the file', () => {
  expect(lines([entry({ note: '=HYPERLINK("http://x")' })])[1]).toContain(
    `"'=HYPERLINK(""http://x"")"`,
  )
})

test('each fill has its km/L, and an estimate is marked as one', () => {
  const at = (day: number) => Date.UTC(2026, 11, day)
  const fill = (id: string, day: number, odo_km: number, detail: object) =>
    entry({ id, at: at(day), odo_km, detail: { litres_ml: 20_000, ...detail } } as Partial<Entry>)
  const [head, first, full, part] = lines([
    fill('a', 1, 50_000, { full: true }),
    fill('b', 8, 50_260, { full: true }),
    fill('c', 15, 50_520, { full: false, level_after: 100 }),
  ])
  expect(head?.endsWith(`${ms.csv.kmPerL},${ms.csv.kmPerKwh},${ms.csv.estimated}`)).toBe(true)
  expect(first?.endsWith(',,,')).toBe(true)
  expect(full?.endsWith(',13.0,,')).toBe(true)
  expect(part?.endsWith(`,13.0,,${ms.csv.yes}`)).toBe(true)
})
