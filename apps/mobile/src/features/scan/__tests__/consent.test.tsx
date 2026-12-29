import { act } from 'react'
import { createRoot } from 'test-renderer'
import Scan from '../../../../app/(app)/scan'

const mockSend = jest.fn(async () => ({ result: { kind: 'unclear' } }))
const mockStored = new Map<string, string>()
let mockUser = 'a'
let mockToken = true
let mockRemove = () => {}
const mockNavigation = {
  addListener: (_: string, listener: () => void) => {
    mockRemove = listener
    return () => {}
  },
}
let mockShrink: () => Promise<void> = async () => {}

jest.mock('react-native-mmkv', () => ({
  createMMKV: () => ({
    getString: (key: string) => mockStored.get(key),
    set: (key: string, value: string) => mockStored.set(key, value),
  }),
}))
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}))
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ replace: jest.fn(), back: jest.fn() }),
  useNavigation: () => mockNavigation,
}))
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }))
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
jest.mock('@/lib/haptics', () => ({ haptic: { warn: jest.fn(), done: jest.fn() } }))
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }))
jest.mock('@/lib/dates', () => ({}))
jest.mock('@/theme', () => ({ YELLOW: '#FFCB05' }))
jest.mock('@/data/api', () => ({
  authHeader: () => (mockToken ? { authorization: 'Bearer t' } : {}),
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
  useSession: () => ({ user: { id: mockUser } }),
}))
jest.mock('@/ui', () => {
  const { createElement } = jest.requireActual('react')
  const all = (props: { children?: unknown }) => createElement('Box', null, props.children)
  return new Proxy(
    {},
    {
      get: (_, name) =>
        name === 'Button' ? (props: object) => createElement('Button', props) : all,
    },
  )
})

const open = async () => {
  const root = createRoot({ textComponentTypes: ['Text', 'Box'] })
  await act(async () => root.render(<Scan />))
  return root
}
const button = (root: Awaited<ReturnType<typeof open>>, title: string) =>
  root.container.queryAll((node) => node.type === 'Button' && node.props.title === title)[0]

test('no photo is sent until this account has agreed, and then it is not asked again', async () => {
  const root = await open()
  expect(mockSend).not.toHaveBeenCalled()
  await act(async () => button(root, 'scan.consentAllow')?.props.onPress())
  expect(mockSend).toHaveBeenCalledTimes(1)

  const second = await open()
  expect(button(second, 'scan.consentAllow')).toBeUndefined()
  expect(mockSend).toHaveBeenCalledTimes(2)

  mockUser = 'b'
  const other = await open()
  expect(button(other, 'scan.consentAllow')).toBeDefined()
  expect(mockSend).toHaveBeenCalledTimes(2)
})

test.each([
  ['closed', () => mockRemove()],
  ['signed out', () => (mockToken = false)],
])('a photo is not sent when the scanner was %s while it was made smaller', async (_, happen) => {
  mockUser = `late ${_}`
  mockToken = true
  let finish = () => {}
  mockShrink = () => new Promise((resolve) => (finish = resolve))
  mockSend.mockClear()
  const root = await open()
  await act(async () => button(root, 'scan.consentAllow')?.props.onPress())
  happen()
  await act(async () => finish())
  expect(mockSend).not.toHaveBeenCalled()
})
