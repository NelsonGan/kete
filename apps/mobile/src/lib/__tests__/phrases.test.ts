import { chooseLanguage } from '@/i18n/language'
import { sayClock, sayDateInline } from '@/lib/dates'
import { joinList, joinPhrases, joinSentences } from '@/lib/phrases'

jest.mock('react-native-mmkv', () => ({
  createMMKV: () => ({ getString: () => undefined, set: () => {}, remove: () => {} }),
}))

afterEach(() => chooseLanguage('en'))

test('Chinese joins words with its own marks', () => {
  expect([joinList(['a', 'b']), joinPhrases('a', 'b'), joinSentences('a', 'b')]).toEqual([
    'a, b',
    'a, b',
    'a. b',
  ])
  chooseLanguage('zh')
  expect([joinList(['a', 'b']), joinPhrases('a', 'b'), joinSentences('a', 'b')]).toEqual([
    'a、b',
    'a，b',
    'a。b',
  ])
})

test('only today, tomorrow and yesterday lose their capital inside a sentence', () => {
  chooseLanguage('ms')
  expect(sayDateInline('2026-12-31', '2026-12-30')).toBe('esok')
  expect(sayDateInline('2027-01-02', '2026-12-30')).toBe('Sabtu')
})

test('midnight is not called morning', () => {
  const at = (time: string) => Date.parse(`2026-12-30T${time}:00+08:00`)
  chooseLanguage('ms')
  expect([sayClock(at('00:00')), sayClock(at('01:00'))]).toEqual(['12 tengah malam', '1 pagi'])
  chooseLanguage('zh')
  expect([sayClock(at('00:00')), sayClock(at('06:00'))]).toEqual(['凌晨 12 点', '早上 6 点'])
})
