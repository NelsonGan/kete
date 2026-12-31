import { track } from '../analytics'
import { askToNotify, notifyAt } from '../notify'

let mockGranted = false
let mockBlocked = false
let mockAnswer = true
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  getPermissionsAsync: async () => ({
    granted: mockGranted,
    status: mockBlocked ? 'denied' : 'undetermined',
    canAskAgain: !mockBlocked,
  }),
  requestPermissionsAsync: async () => ({ granted: mockAnswer }),
  AndroidImportance: {},
  SchedulableTriggerInputTypes: {},
}))
jest.mock('../analytics', () => ({ track: jest.fn() }))

const message = { id: 'park', title: 'VJY4827', body: 'at home', url: '/park', at: 0 }
beforeEach(() => jest.mocked(track).mockClear())

test('an answer is counted with where it was asked, and nothing of the message', async () => {
  mockAnswer = false
  expect(await notifyAt(message, 'parking')).toBe(false)
  expect(jest.mocked(track).mock.calls).toEqual([
    ['Reminders Answered', { allowed: false, where: 'parking' }],
  ])
})

test('a phone that was refused for good is not asked again, or counted', async () => {
  mockBlocked = true
  mockAnswer = false
  expect(await notifyAt(message, 'parking')).toBe(false)
  expect(track).not.toHaveBeenCalled()
  mockBlocked = false
})

test('nothing is counted when it was allowed already', async () => {
  mockGranted = true
  mockAnswer = true
  expect(await askToNotify('settings')).toBe(true)
  expect(await notifyAt(message, 'parking')).toBe(true)
  expect(track).not.toHaveBeenCalled()
})
