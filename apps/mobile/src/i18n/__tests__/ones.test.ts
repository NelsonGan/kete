import { i18next } from '..'

jest.mock('../language', () => ({ currentLanguage: () => 'en', onLanguageChange: () => {} }))

const rules = Object.getOwnPropertyDescriptor(Intl, 'PluralRules') as PropertyDescriptor
// What Hermes is like.
beforeAll(() => Reflect.deleteProperty(Intl, 'PluralRules'))
afterAll(() => Object.defineProperty(Intl, 'PluralRules', rules))

test.each([
  ['ms', '1 hari', '2 hari'],
  ['zh', '1 天', '2 天'],
  ['en', '1 day', '2 days'],
])('%s counts one in its own words on a phone with no plural rules', (lng, one, two) => {
  const t = i18next.getFixedT(lng)
  expect(t('days', { count: 1 })).toBe(one)
  expect(t('days', { count: 2 })).toBe(two)
})
