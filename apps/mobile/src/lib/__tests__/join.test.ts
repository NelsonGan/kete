import { joinCodeIn } from '../pending-join'

jest.mock('react-native-mmkv', () => ({ createMMKV: () => ({}) }))

test('an invite is recognised however the link arrives', () => {
  const code = 'AbCdEfGhIjKlMnOpQrSt'
  expect(joinCodeIn(`/join/${code}`)).toBe(code)
  expect(joinCodeIn(`kete:///join/${code}?x=1`)).toBe(code)
  expect(joinCodeIn('/join/short')).toBeNull()
  expect(joinCodeIn('/garage')).toBeNull()
})
