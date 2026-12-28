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
import { reportError } from '@/lib/errors'
import { api, setToken, whenSignedOut } from './api'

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

interface Session {
  user: SignedIn | null
  signIn: (answer: { token: string; user: SignedIn }) => void
  signOut: () => Promise<void>
  /** The server ended it: signed out elsewhere, or the account is gone. */
  ended: boolean
  rename: (name: string) => void
}

const SessionContext = createContext<Session | null>(null)

export function SessionProvider({
  children,
  onLeave,
}: {
  children: ReactNode
  /** Clears what belongs to the account that is leaving. */
  onLeave: (userId: string) => void
}) {
  const [stored, setStored] = useState<Stored | null>(() => {
    const value = readStored()
    setToken(value?.token ?? null)
    return value
  })
  const [ended, setEnded] = useState(false)
  const queries = useQueryClient()

  const leave = useCallback(
    (userId: string | undefined) => {
      setToken(null)
      writeStored(null)
      setStored(null)
      queries.clear()
      if (userId) onLeave(userId)
    },
    [onLeave, queries],
  )

  useEffect(() => {
    whenSignedOut(() => {
      setEnded(true)
      leave(stored?.user.id)
    })
    return () => whenSignedOut(null)
  }, [leave, stored?.user.id])

  const session = useMemo<Session>(
    () => ({
      user: stored?.user ?? null,
      ended,
      signIn: ({ token, user }) => {
        const next = { token, user: { id: user.id, email: user.email, name: user.name } }
        setToken(token)
        writeStored(next)
        setEnded(false)
        setStored(next)
      },
      signOut: async () => {
        // The server forgets the session if it can be reached. The phone does either way.
        await api('/api/auth/sign-out', { method: 'POST', json: {}, timeoutMs: 4_000 }).catch(
          () => undefined,
        )
        leave(stored?.user.id)
      },
      rename: (name) => {
        if (!stored) return
        const next = { ...stored, user: { ...stored.user, name } }
        writeStored(next)
        setStored(next)
      },
    }),
    [stored, ended, leave],
  )
  return <SessionContext value={session}>{children}</SessionContext>
}

export function useSession(): Session {
  const session = use(SessionContext)
  if (!session) throw new Error('useSession needs SessionProvider above it')
  return session
}
