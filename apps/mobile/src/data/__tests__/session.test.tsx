jest.mock('react-native-nitro-modules', () => ({}))

import { type Entry, newId } from '@kete/shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from 'expo-router/testing-library'
import type { ReactNode } from 'react'
import { GarageProvider, unsentChanges, useSync, useWrite } from '../garage'
import { keepMedia, sendMedia, unsentMedia, useMediaUri } from '../media'
import { SessionProvider, useSession } from '../session'

const mockFiles = new Set<string>()
let mockOnline = false
let mockExpired: () => void
let mockGarages: string[] = []
jest.mock('@/lib/online', () => ({ isOnline: () => mockOnline }))
jest.mock('@/lib/env', () => ({ env: { apiUrl: 'https://example.test' } }))
jest.mock('../api', () => ({
  api: async () => ({
    garages: mockGarages.map((id) => ({ id })),
    rows: {},
    cursor: 'c',
    full: [],
    gone: [],
  }),
  setToken: () => {},
  whenSignedOut: (fn: () => void) => {
    mockExpired = fn
  },
  authHeader: () => ({}),
}))
jest.mock('expo-secure-store', () => ({
  getItem: () => null,
  setItem: () => {},
  deleteItemAsync: async () => {},
}))
jest.mock('expo-file-system', () => {
  class Path {
    uri: string
    constructor(...parts: (string | Path)[]) {
      this.uri = parts.map((part) => (typeof part === 'string' ? part : part.uri)).join('/')
    }
    get name() {
      return this.uri.split('/').at(-1)
    }
    get exists() {
      return mockFiles.has(this.uri)
    }
    create() {
      const parts = this.uri.split('/')
      for (let i = 1; i <= parts.length; i++) mockFiles.add(parts.slice(0, i).join('/'))
    }
    delete() {
      for (const path of mockFiles)
        if (path === this.uri || path.startsWith(`${this.uri}/`)) mockFiles.delete(path)
    }
    copy(to: Path) {
      to.create()
    }
    move(to: Path) {
      this.delete()
      to.create()
    }
    list() {
      return [...mockFiles]
        .filter((path) => path.slice(0, path.lastIndexOf('/')) === this.uri)
        .map((path) => new Path(path))
    }
    static async downloadFileAsync(_: string, to: Path) {
      to.create()
    }
  }
  return { Paths: { document: 'docs' }, File: Path, Directory: Path }
})
const signedIn = (id: string) => ({
  user: { id, email: `${id}@example.test`, name: id },
  token: id,
})
async function session(id: string) {
  const client = new QueryClient()
  const session = await renderHook(() => useSession(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <SessionProvider onLeave={() => {}}>{children}</SessionProvider>
      </QueryClientProvider>
    ),
  })
  await act(() => session.result.current.signIn(signedIn(id)))
  return session.result
}

test('another sign-in and sign-out leave the expired account’s changes and files alone', async () => {
  const account = await session('aina')
  const garage = newId()
  const writer = await renderHook(() => useWrite(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <GarageProvider userId="aina" onRefused={() => {}}>
        {children}
      </GarageProvider>
    ),
  })
  const id = await keepMedia('paper.pdf', true)
  await act(() =>
    writer.result.current({
      table: 'entry',
      put: { id: newId(), garage_id: garage, media: [id] } as Entry,
    }),
  )
  await act(() => mockExpired())
  await writer.unmount()
  expect(account.current.kept?.unsent).toBe(2)
  await act(() => account.current.signIn(signedIn('faiz')))
  expect(unsentMedia()).toBe(0)
  await act(() => account.current.signOut())
  await act(() => account.current.signIn(signedIn('aina')))
  expect(unsentChanges('aina')).toBe(1)
  expect(unsentMedia()).toBe(1)
  expect([...mockFiles].some((path) => path.endsWith(`/${id}`))).toBe(true)
})

test('leaving a garage removes only its downloaded papers, even with matching ids', async () => {
  const own = newId()
  const shared = newId()
  const id = newId()
  mockOnline = true
  mockGarages = [own, shared]
  await session('mei')
  const hook = await renderHook(
    () => ({ sync: useSync(), one: useMediaUri(own, id), two: useMediaUri(shared, id) }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <GarageProvider userId="mei" onRefused={() => {}}>
          {children}
        </GarageProvider>
      ),
    },
  )
  const { one, two, sync } = hook.result.current
  expect(one).not.toBe(two)
  expect(one).toBeTruthy()
  expect(two).toBeTruthy()
  mockGarages = [own]
  await act(() => sync())
  expect(mockFiles.has(one ?? '')).toBe(true)
  expect(mockFiles.has(two ?? '')).toBe(false)
})

test('an explicit sign-out still erases private files if a 401 gets there first', async () => {
  mockOnline = false
  const account = await session('ali')
  const id = await keepMedia('private.pdf', true)
  sendMedia(newId(), [id])
  const leave = account.current.signOut
  await act(() => mockExpired())
  expect(account.current.kept?.unsent).toBe(1)
  await act(() => leave())
  expect([...mockFiles].some((path) => path.endsWith(`/${id}`))).toBe(false)
  expect(account.current.kept).toBeNull()
  await act(() => account.current.signIn(signedIn('ali')))
  expect(unsentMedia()).toBe(0)
})

test('an account deleted late is cleared without touching whoever signed in since', async () => {
  mockOnline = false
  const account = await session('siti')
  const hers = await keepMedia('siti.pdf', true)
  sendMedia(newId(), [hers])
  // What the delete screen was drawn with, before the server signed her out.
  const { erase } = account.current
  await act(() => mockExpired())
  await act(() => account.current.signIn(signedIn('ravi')))
  const his = await keepMedia('ravi.pdf', true)
  sendMedia(newId(), [his])
  expect(account.current.kept?.id).toBe('siti')
  await act(() => erase('siti'))
  expect(account.current.kept).toBeNull()
  expect(account.current.user?.id).toBe('ravi')
  expect([...mockFiles].some((path) => path.endsWith(`/${hers}`))).toBe(false)
  expect([...mockFiles].some((path) => path.endsWith(`/${his}`))).toBe(true)
  expect(unsentMedia()).toBe(1)
})
