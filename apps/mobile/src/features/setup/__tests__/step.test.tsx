import { act, useEffect } from 'react'
import { createRoot } from 'test-renderer'
import { track } from '@/lib/analytics'
import { useSetupStep } from '../useSetupStep'

let mockFocused = true
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) =>
    mockEffect(() => (mockFocused ? effect() : undefined), [mockFocused, effect]),
}))
const mockEffect = useEffect
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }))

function Welcome({ on = true }: { on?: boolean }) {
  useSetupStep('welcome', on)
  return null
}

beforeEach(() => jest.mocked(track).mockClear())

test('a step counts once, when it is first in front', async () => {
  mockFocused = false
  const root = createRoot()
  await act(async () => root.render(<Welcome />))
  expect(track).not.toHaveBeenCalled()
  for (const focused of [true, false, true]) {
    mockFocused = focused
    await act(async () => root.render(<Welcome />))
  }
  expect(jest.mocked(track).mock.calls).toEqual([['Setup Step', { step: 'welcome' }]])
})

test('somebody coming back is not counted', async () => {
  mockFocused = true
  await act(async () => createRoot().render(<Welcome on={false} />))
  expect(track).not.toHaveBeenCalled()
})
