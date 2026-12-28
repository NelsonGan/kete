import { type Key, press } from '../typing'

const money = { decimals: 2, maxDigits: 4 }
const type = (keys: string, start = '') =>
  [...keys].reduce(
    (text, key, i) =>
      press(text, (key === '<' ? 'back' : key) as Key, {
        ...money,
        fresh: i === 0 && start !== '',
      }),
    start,
  )

test('the first key replaces a suggestion and the rest add to it', () => {
  expect(type('75', '60.00')).toBe('75')
  expect(type('<', '60.00')).toBe('')
})

test('a decimal is typed the way it is said', () => {
  expect(type('30.15')).toBe('30.15')
  expect(type('4.05')).toBe('4.05')
  expect(type('.5')).toBe('0.5')
})

test('nothing past the sen, a second point, or a leading nought', () => {
  expect(type('60.005')).toBe('60.00')
  expect(type('6..5')).toBe('6.5')
  expect(type('06')).toBe('6')
  expect(type('123456')).toBe('1234')
})

test('an odometer has no point', () => {
  expect(press('58', '.', { decimals: 0, maxDigits: 7 })).toBe('58')
})
