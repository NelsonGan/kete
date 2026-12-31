import { track } from '../analytics'
import { askToNotify, notifyAt, onAllowed, replacePlan } from '../notify'

let mockGranted = false
let mockBlocked = false
let mockAnswer = true
let mockBooked: string[] = []
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  scheduleNotificationAsync: async ({ identifier }: { identifier: string }) => {
    mockBooked = [...mockBooked.filter((id) => id !== identifier), identifier]
  },
  cancelScheduledNotificationAsync: async (id: string) => {
    mockBooked = mockBooked.filter((other) => other !== id)
  },
  getAllScheduledNotificationsAsync: async () => mockBooked.map((identifier) => ({ identifier })),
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

test('what could not be booked before is planned again after a yes', async () => {
  const then = jest.fn()
  const stop = onAllowed(then)
  mockAnswer = false
  mockGranted = false
  await askToNotify('trial')
  expect(then).not.toHaveBeenCalled()
  mockAnswer = true
  await askToNotify('trial')
  expect(then).toHaveBeenCalledTimes(1)
  stop()
  await askToNotify('trial')
  expect(then).toHaveBeenCalledTimes(1)
})

test('a new plan replaces the old one, but for what is not known to be over', async () => {
  mockGranted = true
  mockBooked = ['plan:trial', 'plan:old', 'park']
  await replacePlan([{ ...message, id: 'new' }], ['trial'])
  expect(mockBooked.sort()).toEqual(['park', 'plan:new', 'plan:trial'])
  await replacePlan([{ ...message, id: 'new' }])
  expect(mockBooked.sort()).toEqual(['park', 'plan:new'])
})

test('a phone is never given more than it keeps, and the first ones go in first', async () => {
  mockBooked = Array.from({ length: 40 }, (_, i) => `cover:${i}`)
  await replacePlan(Array.from({ length: 41 }, (_, i) => ({ ...message, id: `${i}` })))
  expect(mockBooked).toHaveLength(64)
  expect(mockBooked).toContain('plan:0')
  expect(mockBooked).not.toContain('plan:40')
})
