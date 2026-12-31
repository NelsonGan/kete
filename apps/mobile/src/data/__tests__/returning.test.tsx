import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from 'expo-router/testing-library'
import type { ReactNode } from 'react'
import { SessionProvider, useSession } from '../session'

/** What an older Kete left on the phone. */
const mockDay = JSON.stringify('2026-12-30')
jest.mock('react-native-mmkv', () => ({
  createMMKV: ({ id }: { id: string }) => {
    const kept = new Map<string, string>()
    return {
      getString: (key: string) => (id === 'kete-active' ? mockDay : kept.get(key)),
      set: (key: string, value: string) => kept.set(key, value),
      remove: (key: string) => kept.delete(key),
    }
  },
}))
jest.mock('../api', () => ({ setToken: () => {}, whenSignedOut: () => {} }))
jest.mock('../garage', () => ({}))
jest.mock('../media', () => ({ selectMediaAccount: () => {} }))
jest.mock('expo-secure-store', () => ({ getItem: () => null }))

test('a phone that was signed out before an update is not taken for a new one', async () => {
  const client = new QueryClient()
  const { result } = await renderHook(() => useSession(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <SessionProvider onLeave={() => {}}>{children}</SessionProvider>
      </QueryClientProvider>
    ),
  })
  expect(result.current.user).toBeNull()
  expect(result.current.returning).toBe(true)
})
