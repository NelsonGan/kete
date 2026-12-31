import { proScreen, readFrom } from '../pro'

test('the Pro screen knows what led to it, and takes no other word from a link', () => {
  expect(readFrom(new URLSearchParams(proScreen('scan').split('?')[1]).get('from'))).toBe('scan')
  expect(readFrom('VJY4827')).toBe('other')
  expect(readFrom(undefined)).toBe('other')
})
