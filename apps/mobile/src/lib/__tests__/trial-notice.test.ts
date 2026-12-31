import { Alert, AppState, Linking } from 'react-native'
import { offerNotice } from '@/features/pro/useTrialNotice'
import { track } from '../analytics'
import { askToNotify, notifyState } from '../notify'

jest.mock('../analytics', () => ({ track: jest.fn() }))
jest.mock('../errors', () => ({ reportError: jest.fn() }))
jest.mock('../notify', () => ({ askToNotify: jest.fn(async () => true), notifyState: jest.fn() }))

jest.mock('@/data', () => ({ useAccount: jest.fn() }))
const mockAsked = new Map<string, boolean>()
jest.mock('../store', () => ({
  createJsonStore: () => ({
    get: (key: string) => mockAsked.get(key),
    set: (key: string, value: boolean) => mockAsked.set(key, value),
  }),
}))
AppState.currentState = 'active'

const t = ((key: string) => key) as unknown as Parameters<typeof offerNotice>[1]
const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue()
const press = async (state: 'allowed' | 'ask' | 'refused', button: number) => {
  jest.clearAllMocks()
  jest.mocked(notifyState).mockResolvedValue(state)
  mockAsked.clear()
  await offerNotice('one', t)
  alert.mock.calls[0]?.[2]?.[button]?.onPress?.()
}

test('somebody who is told of things already is not asked', async () => {
  await press('allowed', 1)
  expect(alert).not.toHaveBeenCalled()
})
test('the phone only asks after a yes, and settings open when it was refused before', async () => {
  await press('ask', 1)
  expect(askToNotify).toHaveBeenCalledWith('trial')
  await press('refused', 1)
  expect(askToNotify).not.toHaveBeenCalled()
  expect(settings).toHaveBeenCalled()
})
test('a no asks the phone nothing', async () => {
  await press('ask', 0)
  expect(askToNotify).not.toHaveBeenCalled()
  expect(track).toHaveBeenCalledWith('Reminders Answered', { allowed: false, where: 'trial' })
})
test('one trial is asked about once, and the next one again', async () => {
  await press('ask', 0)
  await offerNotice('one', t)
  expect(alert).toHaveBeenCalledTimes(1)
  await offerNotice('two', t)
  expect(alert).toHaveBeenCalledTimes(2)
})
