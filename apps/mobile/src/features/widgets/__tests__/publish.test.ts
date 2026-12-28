import type { WidgetSnapshot } from '@kete/shared'
import { argb, widgetDocument } from '../publish'

test('colours are spelt the one way both platforms read', () => {
  expect(argb('#FFCB05')).toBe('#FFFFCB05')
  expect(argb('rgba(21,24,29,0.72)')).toBe('#B815181D')
  expect(argb('rgba(255,255,255,0.2)')).toBe('#33FFFFFF')
})

test('every colour a widget is sent is one it can read, by day and by night', () => {
  const vehicle = { id: 'a', name: 'Myvi', plate: 'VJY 4827', face: 'laut', days: [] } as const
  const snapshot: WidgetSnapshot = {
    version: 1,
    current: 'a',
    nothingDue: '',
    vehicles: [{ ...vehicle, days: [] }],
  }
  const { colors, faces } = JSON.parse(widgetDocument(snapshot))
  expect(Object.keys(faces)).toEqual(['laut'])
  for (const set of [colors.light, colors.dark, faces.laut.light, faces.laut.dark]) {
    for (const color of Object.values(set)) expect(color).toMatch(/^#[0-9A-F]{8}$/)
  }
})
