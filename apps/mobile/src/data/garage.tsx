import {
  type Entry,
  eachDriver,
  type GarageSummary,
  type MutationResult,
  newId,
  type Person,
  type Rows,
  type SyncResponse,
  type TableName,
  type Vehicle,
  withOwnBudi,
} from '@kete/shared'
import { onlineManager } from '@tanstack/react-query'
import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react'
import { AppState } from 'react-native'
import { createMMKV } from 'react-native-mmkv'
import { reportError } from '@/lib/errors'
import { isOnline } from '@/lib/online'
import { wipe } from '@/lib/store'
import { ApiError, api } from './api'
import { keepGarageMedia, sendMedia } from './media'
import {
  type Change,
  emptyState,
  emptyTables,
  garageOf,
  groupEntries,
  type Pending,
  type Refusal,
  Replica,
  type ReplicaState,
} from './replica'

const storage = createMMKV({ id: 'kete-garage' })
/** Bump when a stored shape changes, to fetch everything again instead of misreading it. */
const SHAPE = 2

function load(userId: string): { state: ReplicaState; queue: Pending[] } {
  const read = <T,>(key: string): T | null => {
    try {
      const raw = storage.getString(`${userId}:${key}`)
      return raw ? (JSON.parse(raw) as T) : null
    } catch {
      return null
    }
  }
  const saved = read<ReplicaState & { shape: number }>('state')
  const state =
    saved?.shape === SHAPE
      ? { ...emptyState(), ...saved, tables: { ...emptyTables(), ...saved.tables } }
      : emptyState()
  return { state, queue: read<Pending[]>('queue') ?? [] }
}

/** Ends the writing of a garage that is open, so nothing late puts it back on the disk. */
const closers = new Set<() => void>()

/** Stops an open garage from sending or writing, and leaves what it wrote. */
export function closeGarage(): void {
  for (const close of closers) close()
  closers.clear()
}

/** How many changes of this account's never reached the server. */
export const unsentChanges = (userId: string): number => load(userId).queue.length

export function forgetGarage(userId: string): void {
  closeGarage()
  eraseGarage(userId)
}

/** What is stored for an account, when it is another one's garage that is open. */
export function eraseGarage(userId: string): void {
  storage.remove(`${userId}:queue`)
  storage.remove(`${userId}:state`)
  if (!storage.length) wipe(storage)
}

function open(userId: string): Replica {
  const { state, queue } = load(userId)
  let closed = false
  closers.add(() => {
    closed = true
  })
  const write = (state: ReplicaState) =>
    storage.set(`${userId}:state`, JSON.stringify({ ...state, shape: SHAPE }))
  return new Replica(
    {
      push: async (ops) => {
        // Another account may have signed in while the last batch was on its way.
        if (closed) throw new ApiError(0, 'closed')
        return (
          await api<{ results: MutationResult[] }>('/v1/mutate', { method: 'POST', json: { ops } })
        ).results
      },
      pull: async (cursor) => {
        if (closed) throw new ApiError(0, 'closed')
        const answer = await api<SyncResponse>(
          `/v1/sync${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
          {
            timeoutMs: 25_000,
          },
        )
        if (closed) throw new ApiError(0, 'closed')
        keepGarageMedia(answer.garages.map((g) => g.id))
        return answer
      },
      saveQueue: (next) => {
        if (!closed) storage.set(`${userId}:queue`, JSON.stringify(next))
      },
      // Save the confirmed rows separately from the changes still waiting.
      saveState: (next) => {
        if (!closed) write(next)
      },
    },
    state,
    queue,
  )
}

/** Where the garage of somebody with no account yet is kept. No user has this id. */
const SETUP = 'setup'

/**
 * The garage being set up before signing in. It is the same replica as any other, so
 * every form and card works in it, and it has nobody to send to. `setup.ts` moves
 * what is in it to the account.
 */
export function openSetup(): Replica {
  const { queue } = load(SETUP)
  const id = queue[0] ? garageOf(queue[0]) : newId()
  // One person, under the garage's own id so that it is the same one after a restart.
  const me: Person = {
    id,
    garage_id: id,
    user_id: null,
    name: '',
    budi: true,
    quota_ml: null,
    balance_ml: null,
    balance_at: null,
    sort: 0,
  }
  const never = () => Promise.reject(new ApiError(0, 'closed'))
  return new Replica(
    {
      push: never,
      pull: never,
      saveState: () => undefined,
      saveQueue: (next) => storage.set(`${SETUP}:queue`, JSON.stringify(next)),
    },
    {
      ...emptyState(),
      tables: { ...emptyTables(), person: { [id]: me } },
      garages: [{ id, name: '', owner_id: SETUP, role: 'owner', pro: false, members: [] }],
      syncedAt: 0,
    },
    queue,
  )
}

export const forgetSetup = (): void => void storage.remove(`${SETUP}:queue`)

interface GarageContext {
  replica: Replica
  sync: () => Promise<void>
}
const Context = createContext<GarageContext | null>(null)

/** Keeps the signed-in driver's garage on the phone, and in step with the server. */
export function GarageProvider({
  userId,
  onRefused,
  children,
}: {
  userId: string
  onRefused: (refusal: Refusal) => void
  children: ReactNode
}) {
  const replica = useMemo(() => open(userId), [userId])
  const refused = useRef(onRefused)
  refused.current = onRefused

  const sync = useCallback(async () => {
    if (!isOnline()) return
    try {
      await replica.sync()
    } catch (error) {
      // Offline is ordinary, and being signed out is dealt with elsewhere.
      if (error instanceof ApiError && (error.offline || error.status === 401)) return
      reportError(error, { where: 'sync' })
    }
  }, [replica])

  useEffect(() => {
    const stopRetry = replica.retryWith(sync)
    replica.onRefused = (refusal) => refused.current(refusal)
    void sync()
    const front = AppState.addEventListener('change', (state) => {
      if (state === 'active') void sync()
    })
    const connected = onlineManager.subscribe((online) => {
      if (online) void sync()
    })
    return () => {
      stopRetry()
      replica.onRefused = null
      front.remove()
      connected()
    }
  }, [replica, sync])

  const value = useMemo(() => ({ replica, sync }), [replica, sync])
  return <Context value={value}>{children}</Context>
}

/** The same for somebody who has not signed in: kept on the phone, and never sent. */
export function SetupProvider({ children }: { children: ReactNode }) {
  const value = useMemo(() => ({ replica: openSetup(), sync: async () => undefined }), [])
  return <Context value={value}>{children}</Context>
}

function useContextValue(): GarageContext {
  const value = use(Context)
  if (!value) throw new Error('The garage needs GarageProvider above it')
  return value
}

function useReplica<T>(select: (replica: Replica) => T): T {
  const { replica } = useContextValue()
  return useSyncExternalStore(replica.subscribe, () => select(replica))
}

export function useRefusal() {
  const { replica, sync } = useContextValue()
  const queue = useReplica((r) => r.queue)
  const pending = queue.find((q) => q.refused === 'vehicle_limit') ?? queue.find((q) => q.refused)
  const busy = useReplica((r) => r.syncing)
  return {
    pending,
    queue,
    busy,
    sync: () => {
      if (pending && isOnline()) replica.retryRefused(garageOf(pending))
      return sync()
    },
    discard: () => {
      if (pending) replica.discard(pending.op)
    },
  }
}

/** Writes changes: shown at once, queued, and sent when there is a signal. */
export function useWrite(): (...changes: Change[]) => void {
  const { replica, sync } = useContextValue()
  return useCallback(
    (...changes) => {
      replica.write(changes)
      // Only now: a photo nobody saved with anything never leaves the phone.
      for (const change of changes) {
        if ('put' in change && 'media' in change.put) {
          sendMedia(change.put.garage_id, change.put.media)
        }
      }
      void sync()
    },
    [replica, sync],
  )
}

/** The tables as they are when it is called, for a change that depends on them. Reading does not re-render. */
export function useTablesNow(): () => Replica['state']['tables'] {
  const { replica } = useContextValue()
  return useCallback(() => replica.state.tables, [replica])
}

export const useSync = () => useContextValue().sync

interface SyncStatus {
  waiting: number
  syncing: boolean
  failed: boolean
  /** False until the server has answered once, so nothing says "empty" too early. */
  ready: boolean
}
export function useSyncStatus(): SyncStatus {
  const waiting = useReplica((r) => r.queue.length)
  const syncing = useReplica((r) => r.syncing)
  const ready = useReplica((r) => r.state.syncedAt !== null)
  const failed = useReplica((r) => r.failed)
  return { waiting, syncing, ready, failed }
}

export const useTable = <T extends TableName>(table: T): Record<string, Rows[T]> =>
  useReplica((r) => r.state.tables[table] as Record<string, Rows[T]>)

export const useGarages = (): GarageSummary[] => useReplica((r) => r.state.garages)

/** The garage this driver owns, where anything new goes. */
export function useOwnGarage(): GarageSummary | null {
  return useGarages().find((g) => g.role === 'owner') ?? null
}

const bySort = (a: { sort: number; id: string }, b: { sort: number; id: string }) =>
  a.sort - b.sort || (a.id < b.id ? -1 : 1)

export function useVehicles(options: { archived?: boolean } = {}): Vehicle[] {
  const table = useTable('vehicle')
  const archived = options.archived ?? false
  return useMemo(
    () =>
      Object.values(table)
        .filter((v) => (v.archived_at !== null) === archived)
        .sort(bySort),
    [table, archived],
  )
}
export const useVehicle = (id: string | null | undefined): Vehicle | null =>
  useTable('vehicle')[id ?? ''] ?? null

/**
 * The drivers of one garage. Without one, everybody in any of them, each once: somebody
 * who joined a family has a row there and another in their own garage.
 */
export function usePeople(garageId?: string | null): Person[] {
  const table = useTable('person')
  const own = useOwnGarage()?.id ?? null
  return useMemo(() => {
    const people = withOwnBudi(Object.values(table).sort(bySort), own)
    return garageId ? people.filter((p) => p.garage_id === garageId) : eachDriver(people, own)
  }, [table, garageId, own])
}

// One grouping for the whole app, kept as long as the entries have not changed.
let grouped: { from: Record<string, Entry>; to: Map<string, Entry[]> } | null = null
const NONE: Entry[] = []

/** A vehicle's entries, newest first. */
export function useEntries(vehicleId: string | null | undefined): Entry[] {
  const table = useTable('entry')
  if (grouped?.from !== table) {
    grouped = { from: table, to: groupEntries(table, grouped?.to ?? new Map()) }
  }
  return grouped.to.get(vehicleId ?? '') ?? NONE
}
export const useEntry = (id: string | null | undefined): Entry | null =>
  useTable('entry')[id ?? ''] ?? null
