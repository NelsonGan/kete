import { useQueryClient } from '@tanstack/react-query'
import * as SecureStore from 'expo-secure-store'
import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { createMMKV } from 'react-native-mmkv'
import { forgetWho, identify } from '@/lib/analytics'
import { reportError } from '@/lib/errors'
import { createJsonStore } from '@/lib/store'
import { api, setToken, whenSignedOut } from './api'
import { closeGarage, eraseGarage, forgetGarage, forgetSetup, unsentChanges } from './garage'
import { forgetMedia, selectMediaAccount, unsentMedia } from './media'

export interface SignedIn {
  id: string
  email: string
  name: string
}
interface Stored {
  token: string
  user: SignedIn
}

const KEY = 'kete.session'
/**
 * An unsigned simulator build has no keychain, and asking it throws. Only there,
 * the session is kept beside the app's other settings instead.
 */
const devStore = __DEV__ ? createMMKV({ id: 'kete-dev-session' }) : null

function readStored(): Stored | null {
  let raw: string | null = null
  try {
    raw = SecureStore.getItem(KEY)
  } catch (error) {
    if (!devStore) reportError(error, { where: 'session read' })
  }
  raw ??= devStore?.getString('session') ?? null
  try {
    const value = raw ? (JSON.parse(raw) as Stored) : null
    return value?.token && value.user?.id ? value : null
  } catch {
    return null
  }
}

function writeStored(value: Stored | null): void {
  const raw = value ? JSON.stringify(value) : null
  if (raw) devStore?.set('session', raw)
  else devStore?.remove('session')
  try {
    if (raw) SecureStore.setItem(KEY, raw)
    else void SecureStore.deleteItemAsync(KEY).catch(() => undefined)
  } catch (error) {
    if (!devStore) reportError(error, { where: 'session write' })
  }
}

/** An account the server signed out before everything it wrote had been sent. */
interface Kept {
  id: string
  email: string
  unsent: number
}
const keptStore = createJsonStore<Kept | null>('kete-kept', (v) =>
  v && typeof v === 'object' && 'email' in v ? (v as Kept) : null,
)
const KEPT = 'kept'

/** Whether anybody has ever signed in on this phone. */
const hadStore = createJsonStore<boolean>('kete-had-account', (v) => v === true)
const HAD = 'had'
/** The last day it was opened signed in, from before the line above was kept. */
const activeStore = createJsonStore<string | null>('kete-active', (v) =>
  typeof v === 'string' ? v : null,
)
function rememberAccount(): void {
  try {
    if (!hadStore.get(HAD)) hadStore.set(HAD, true)
  } catch {
    // No room on the phone. Signing in matters more.
  }
}

interface Session {
  user: SignedIn | null
  signIn: (answer: { token: string; user: SignedIn }) => void
  signOut: () => Promise<void>
  /** Clears a deleted account off the phone once somebody else has signed in. */
  erase: (userId: string) => void
  /** The server ended it: signed out elsewhere, or the account is gone. */
  ended: boolean
  /** What is still on this phone for somebody who was signed out, until they are back. */
  kept: Kept | null
  /** Somebody has signed in on this phone before, so whoever is here is not new to Kete. */
  returning: boolean
  rename: (name: string) => void
}

const SessionContext = createContext<Session | null>(null)

export function SessionProvider({
  children,
  onLeave,
}: {
  children: ReactNode
  /** Clears what belongs to the account that is leaving. */
  onLeave: () => void
}) {
  const [stored, setStored] = useState<Stored | null>(() => {
    const value = readStored()
    setToken(value?.token ?? null)
    selectMediaAccount(value?.user.id ?? null)
    if (value) identify(value.user.id)
    if (value || activeStore.get('day')) rememberAccount()
    return value
  })
  const [ended, setEnded] = useState(false)
  const kept = keptStore.useValue(KEPT)
  const returning = hadStore.useValue(HAD)
  const queries = useQueryClient()

  const leave = useCallback(
    (user: SignedIn | undefined, forced: boolean) => {
      setToken(null)
      writeStored(null)
      setStored(null)
      queries.clear()
      if (!user) return
      // A setup that never reached this account is not for whoever signs in next.
      forgetSetup()
      const unsent = forced ? unsentChanges(user.id) + unsentMedia() : 0
      if (unsent > 0) {
        // Nobody asked to leave. A week of fills logged offline waits for them.
        closeGarage()
        keptStore.set(KEPT, { id: user.id, email: user.email, unsent })
      } else {
        forgetGarage(user.id)
        forgetMedia(user.id)
        if (keptStore.get(KEPT)?.id === user.id) keptStore.remove(KEPT)
      }
      selectMediaAccount(null)
      forgetWho()
      onLeave()
    },
    [onLeave, queries],
  )

  useEffect(() => {
    whenSignedOut(() => {
      setEnded(true)
      leave(stored?.user, true)
    })
    return () => whenSignedOut(null)
  }, [leave, stored?.user])

  const session = useMemo<Session>(
    () => ({
      user: stored?.user ?? null,
      ended,
      kept,
      returning,
      signIn: ({ token, user }) => {
        if (kept?.id === user.id) keptStore.remove(KEPT)
        selectMediaAccount(user.id)
        const next = { token, user: { id: user.id, email: user.email, name: user.name } }
        setToken(token)
        writeStored(next)
        setEnded(false)
        identify(user.id)
        rememberAccount()
        setStored(next)
      },
      signOut: async () => {
        // The server forgets the session if it can be reached. The phone does either way.
        await api('/api/auth/sign-out', { method: 'POST', json: {}, timeoutMs: 4_000 }).catch(
          () => undefined,
        )
        leave(stored?.user, false)
      },
      erase: (userId) => {
        eraseGarage(userId)
        forgetMedia(userId)
        if (keptStore.get(KEPT)?.id === userId) keptStore.remove(KEPT)
      },
      rename: (name) => {
        if (!stored) return
        const next = { ...stored, user: { ...stored.user, name } }
        writeStored(next)
        setStored(next)
      },
    }),
    [stored, ended, kept, returning, leave],
  )
  return <SessionContext value={session}>{children}</SessionContext>
}

export function useSession(): Session {
  const session = use(SessionContext)
  if (!session) throw new Error('useSession needs SessionProvider above it')
  return session
}
