import { act } from 'react'
import { createRoot } from 'test-renderer'
import { track } from '@/lib/analytics'
import Scan from '../../../../app/(app)/scan'

const mockSend = jest.fn(async () => ({ result: { kind: 'unclear' } }))
let mockToken = true
let mockRemove = () => {}
const mockNavigation = {
  addListener: (_: string, listener: () => void) => {
    mockRemove = listener
    return () => {}
  },
}
let mockShrink: () => Promise<void> = async () => {}

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}))
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ replace: jest.fn(), back: jest.fn() }),
  useNavigation: () => mockNavigation,
}))
jest.mock('expo-image', () => ({ Image: () => null }))
jest.mock('expo-image-picker', () => ({}))
jest.mock('expo-camera', () => ({
  CameraView: () => null,
  useCameraPermissions: () => [{ granted: true }, jest.fn()],
}))
jest.mock('@/features/log/draft', () => ({}))
jest.mock('@/features/share-in/useSharedIn', () => ({
  takeShared: () => ({ uri: 'file://receipt.jpg' }),
}))
const mockWarn = jest.fn()
jest.mock('@/lib/haptics', () => ({ haptic: { warn: () => mockWarn(), done: jest.fn() } }))
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }))
jest.mock('@/lib/dates', () => ({}))
jest.mock('@/theme', () => ({
  YELLOW: '#FFCB05',
  useTheme: () => ({ scheme: 'light' }),
}))
jest.mock('@/data/api', () => ({
  authHeader: () => (mockToken ? { authorization: 'Bearer t' } : {}),
  sessionGuard: () => () => mockToken,
}))
jest.mock('@/data', () => ({
  ApiError: class extends Error {},
  photoForReading: async (uri: string) => {
    await mockShrink()
    return uri
  },
  useAccount: () => ({ data: null }),
  useCurrentVehicle: () => [null],
  useScan: () => ({ mutateAsync: mockSend }),
}))
jest.mock('@/ui', () => {
  const { createElement } = jest.requireActual('react')
  const all = (props: { children?: unknown }) => createElement('Box', null, props.children)
  return new Proxy({}, { get: () => all })
})

const open = async () => {
  const root = createRoot({ textComponentTypes: ['Text', 'Box'] })
  await act(async () => root.render(<Scan />))
  return root
}

beforeEach(() => {
  mockToken = true
  mockShrink = async () => {}
  mockSend.mockClear()
  mockWarn.mockClear()
  jest.mocked(track).mockClear()
})

test('a photo shared from another app is read at once', async () => {
  await open()
  expect(mockSend).toHaveBeenCalledTimes(1)
})

test.each([
  ['closed', () => mockRemove()],
  ['signed out', () => (mockToken = false)],
])('a photo is not sent when the scanner was %s while it was made smaller', async (_, happen) => {
  let finish = () => {}
  mockShrink = () => new Promise((resolve) => (finish = resolve))
  await open()
  happen()
  await act(async () => finish())
  expect(mockSend).not.toHaveBeenCalled()
})

test('an answer that comes after the scanner was closed is not felt', async () => {
  let answer = (_: { result: { kind: string } }) => {}
  mockSend.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
  await open()
  expect(mockSend).toHaveBeenCalledTimes(1)
  mockRemove()
  await act(async () => answer({ result: { kind: 'unclear' } }))
  expect(mockWarn).not.toHaveBeenCalled()
})

test('a failure after the scanner was closed is counted and not felt', async () => {
  let fail = (_: Error) => {}
  mockSend.mockImplementationOnce(() => new Promise((_, reject) => (fail = reject)))
  await open()
  mockRemove()
  await act(async () => fail(new Error('slow')))
  expect(track).toHaveBeenCalledWith('Photo Read', { outcome: 'failed' })
  expect(mockWarn).not.toHaveBeenCalled()
})

test('a failure after signing out is nobody’s', async () => {
  let fail = (_: Error) => {}
  mockSend.mockImplementationOnce(() => new Promise((_, reject) => (fail = reject)))
  await open()
  mockToken = false
  await act(async () => fail(new Error('signed out')))
  expect(track).not.toHaveBeenCalled()
})
