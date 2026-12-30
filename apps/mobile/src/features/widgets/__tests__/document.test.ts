import { WIDGETS, type WidgetSnapshot, widgetPrefs } from '@kete/shared'
import { argb, widgetDocument } from '../document'

const vehicle = {
  id: 'a',
  name: 'Myvi',
  plate: 'VJY 4827',
  evPlate: false,
  cycle: false,
  electric: false,
  face: 'laut',
  actions: [],
  days: [],
} as const
const snapshot: WidgetSnapshot = {
  version: 1,
  current: 'a',
  nothingDue: '',
  parked: null,
  notParked: { title: '', line: '' },
  vehicles: [{ ...vehicle, actions: [], days: [] }],
}
const made = (prefs: object = {}, pro = true, pictures = {}) =>
  JSON.parse(widgetDocument(snapshot, { prefs: widgetPrefs(prefs), pro, pictures }))

test('colours are spelt the one way both platforms read', () => {
  expect(argb('#FFCB05')).toBe('#FFFFCB05')
  expect(argb('rgba(21,24,29,0.72)')).toBe('#B815181D')
  expect(argb('rgba(255,255,255,0.2)')).toBe('#33FFFFFF')
})

test('every colour a widget is sent is one it can read, by day and by night', () => {
  const { colors, faces } = made()
  for (const set of [colors, ...Object.values<typeof colors>(faces)]) {
    for (const color of [...Object.values(set.light), ...Object.values(set.dark)])
      expect(color).toMatch(/^#[0-9A-F]{8}$/)
  }
})

test('the colours of every ground a widget was given go with it', () => {
  // The vehicle's own, the ones the widgets come in, and the one that was chosen.
  const { faces, looks } = made({ tank: { ground: 'jalan' } })
  expect(Object.keys(faces).sort()).toEqual(['card', 'jalan', 'laut', 'malam'])
  expect(looks.tank).toEqual({ ground: 'jalan', vehicle: null, receipt: false })
  expect(Object.keys(looks)).toEqual([...WIDGETS])
})

test('only the month is ever a receipt', () => {
  const { looks } = made({ month: { show: 'receipt' } })
  const receipts = WIDGETS.filter((kind) => looks[kind].receipt)
  expect(receipts).toEqual(['month'])
})

test('without Pro all but two are locked', () => {
  expect(made().locked).toEqual([])
  expect(made({}, false).locked).toEqual(WIDGETS.slice(2))
})

test('every icon and tile a widget asks for is there', () => {
  const { icons, colors } = made()
  for (const name of ['fuel', 'charge', 'toll', 'care', 'cover', 'wash', 'other', 'odometer'])
    expect(icons[name]).toMatch(/^M/)
  for (const name of ['park', 'scan', 'lock']) expect(icons[name]).toMatch(/^M/)
  for (const group of ['fuel', 'toll', 'care', 'cover', 'wash', 'other'])
    expect(colors.light).toHaveProperty(`${group}Tile`)
})

test('a vehicle with no pictures yet says so instead of failing', () => {
  expect(made().vehicles[0].pictures).toEqual({})
  expect(made({}, true, { a: { side: 'x.png' } }).vehicles[0].pictures).toEqual({ side: 'x.png' })
})
