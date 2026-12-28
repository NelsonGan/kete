import {
  type Entry,
  type GarageSummary,
  type Mutation,
  type MutationError,
  type MutationResult,
  newId,
  type Rows,
  type SyncResponse,
  TABLE_NAMES,
  type TableName,
} from '@kete/shared'

/**
 * The phone's copy of what is on the server, and what the server has not heard yet.
 *
 * D1 is the truth. This is what lets a fill be saved in a basement car park: a
 * change shows at once, waits in a queue, and is sent when there is a signal. The
 * rules, all in one place with nothing native in it, so they can be tested:
 *
 * - Only edits still on this phone can be combined. Save the exact request before
 *   sending: if its answer is lost, retry under the same id.
 * - An acceptance saves the row and its revision without moving the pull cursor.
 * - They are sent in an order the server can take: what was deleted, then each row
 *   after the ones it points at. Whatever pointed at something deleted lets go of it.
 * - Refused changes stay in the queue. Confirmed rows stay separate so that
 *   discarding a local edit never sends a delete to the server.
 */
export type Tables = { [T in TableName]: Record<string, Rows[T]> }

export interface ReplicaState {
  tables: Tables
  revisions: Record<string, number>
  garages: GarageSummary[]
  /** A full pull also covers rows that are absent because they were deleted. */
  through: Record<string, number>
  cursor: string | null
  /** When the server last answered. Null until it has once. */
  syncedAt: number | null
}

export interface Refusal {
  code: MutationError
  table: TableName
}

export type Pending = Mutation & {
  phase?: 'sent'
  refused?: MutationError
  /** Keep unsent edits until we know whether Undo actually restored the row. */
  beforeDelete?: Pending[]
}
export type Change =
  | { table: TableName; put: Rows[TableName]; undo?: boolean }
  | { table: TableName; del: { id: string; garage_id: string } }

interface ReplicaIo {
  push(ops: Mutation[]): Promise<MutationResult[]>
  pull(cursor: string | null): Promise<SyncResponse>
  saveState(state: ReplicaState): void
  saveQueue(queue: Pending[]): void
}

export const emptyTables = (): Tables => ({
  person: {},
  vehicle: {},
  entry: {},
  reminder: {},
  document: {},
  trip: {},
})

export const emptyState = (): ReplicaState => ({
  tables: emptyTables(),
  revisions: {},
  garages: [],
  through: {},
  cursor: null,
  syncedAt: null,
})

const BATCH = 50
/** A row comes after everything it can point at. */
const ORDER: readonly TableName[] = ['person', 'vehicle', 'entry', 'reminder', 'trip', 'document']
/** What only points at a row, and stays when it goes. The server clears the same ones. */
const MENTIONS: Partial<Record<TableName, { tables: TableName[]; field: string }>> = {
  person: { tables: ['vehicle', 'entry', 'document'], field: 'person_id' },
  entry: { tables: ['document'], field: 'entry_id' },
}
type Loose = Record<string, unknown>
/** The row without its mention of one that is gone, or the same row. */
function letGo<R extends object>(row: R, table: TableName, gone: TableName, id: string): R {
  const mention = MENTIONS[gone]
  return mention?.tables.includes(table) && (row as Loose)[mention.field] === id
    ? { ...row, [mention.field]: null }
    : row
}
const targetOf = (op: Mutation) => ('put' in op ? op.put.id : op.del.id)
const same = (op: Mutation, table: TableName, id: string) =>
  op.table === table && targetOf(op) === id

export const garageOf = (op: Mutation) => ('put' in op ? op.put : op.del).garage_id
const childOf = (op: Mutation, id: string) =>
  'put' in op && 'vehicle_id' in op.put && op.put.vehicle_id === id

// An answer may have been lost for a whole batch. Its operations stay ahead of
// later edits, even on restart. A definitive refusal made no change on D1.
function ordered(queue: Pending[]): Pending[] {
  const frozen: Pending[] = []
  const rows = new Map<string, Pending>()
  for (const op of queue) {
    if (op.phase) {
      frozen.push(op)
      continue
    }
    const key = 'put' in op && op.undo ? op.op : `${op.table}:${targetOf(op)}`
    const before = rows.get(key)
    if (before && 'put' in before && 'put' in op) {
      rows.set(key, {
        ...op,
        baseRev: before.baseRev,
        fields: [
          ...new Set([
            ...(before.fields ?? Object.keys(before.put)),
            ...(op.fields ?? Object.keys(op.put)),
          ]),
        ],
      })
    } else rows.set(key, op)
  }
  const priority = (q: Pending) => {
    if ('del' in q) return -1
    const archived = q.table === 'vehicle' && 'archived_at' in q.put && q.put.archived_at !== null
    return ORDER.indexOf(q.table) * 2 - Number(archived)
  }
  return [...frozen, ...[...rows.values()].sort((a, b) => priority(a) - priority(b))]
}

export class Replica {
  state: ReplicaState
  queue: Pending[]
  #confirmed: ReplicaState
  syncing = false
  failed = false
  #delay = 2000
  #timer?: ReturnType<typeof setTimeout>
  #retry?: () => void
  readonly #io: ReplicaIo
  readonly #listeners = new Set<() => void>()
  #running: Promise<void> | null = null
  #again = false
  onRefused: ((refusal: Refusal) => void) | null = null

  constructor(io: ReplicaIo, state: ReplicaState, queue: Pending[]) {
    this.#io = io
    this.state = state
    this.#confirmed = state
    this.queue = ordered(queue)
    this.#overlay()
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => void this.#listeners.delete(listener)
  }

  #tell(): void {
    for (const listener of this.#listeners) listener()
  }

  #set<T extends TableName>(table: T, rows: Record<string, Rows[T]>): void {
    this.state = { ...this.state, tables: { ...this.state.tables, [table]: rows } }
  }

  #overlay(queue = this.queue): void {
    const mine = new Set(this.state.garages.map((g) => g.id))
    // Clear mentions in the view only, until the delete can no longer be cancelled.
    const deletes: Mutation[] = []
    for (const op of queue) {
      const garage = garageOf(op)
      if (this.state.syncedAt !== null && !mine.has(garage)) continue
      if (op.refused === 'not_member' || op.refused === 'conflict') continue
      if ('del' in op && !op.phase) {
        deletes.push(op)
        continue
      }
      if (
        'put' in op &&
        op.baseRev &&
        !op.undo &&
        this.state.syncedAt !== null &&
        !this.state.tables[op.table][op.put.id]
      )
        continue
      this.#show(op)
    }
    for (const op of deletes) this.#show(op)
  }

  #show(op: Mutation): void {
    if ('put' in op) {
      const rows = this.state.tables[op.table] as Record<string, Rows[TableName]>
      // A pending edit and an acknowledgement both change only their own fields.
      const prior = rows[op.put.id]
      const fields = op.fields
      const row =
        prior && fields && !op.undo
          ? {
              ...prior,
              ...Object.fromEntries(Object.entries(op.put).filter(([key]) => fields.includes(key))),
            }
          : op.put
      this.#set(op.table, { ...rows, [op.put.id]: row } as never)
    } else {
      this.#hide(op.table, op.del.id)
    }
  }

  #hide(table: TableName, id: string): void {
    const { [id]: gone, ...rest } = this.state.tables[table] as Record<string, Rows[TableName]>
    if (gone) this.#set(table, rest as never)
    for (const other of MENTIONS[table]?.tables ?? []) {
      const rows = this.state.tables[other] as Record<string, Rows[TableName]>
      const next = Object.entries(rows).map(
        ([key, row]) => [key, letGo(row, other, table, id)] as const,
      )
      if (next.some(([key, row]) => row !== rows[key])) {
        this.#set(other, Object.fromEntries(next) as never)
      }
    }
    if (table !== 'vehicle') return
    // The vehicle and its history disappear together, even before the next pull.
    for (const child of ['entry', 'reminder', 'document', 'trip'] as const) {
      const rows = this.state.tables[child] as Record<string, { vehicle_id: string | null }>
      const kept = Object.fromEntries(Object.entries(rows).filter(([, r]) => r.vehicle_id !== id))
      if (Object.keys(kept).length !== Object.keys(rows).length) this.#set(child, kept as never)
    }
  }

  /** Saves a change here and queues it for the server. Never waits, never fails for want of signal. */
  write(changes: readonly Change[]): void {
    const before = this.state
    let queue = [...this.queue]
    for (const change of changes) {
      const op: Pending = { op: newId(), ...change }
      const id = targetOf(op)
      op.baseRev = this.state.revisions[`${op.table}:${id}`] ?? 0
      const here = (q: Pending) => same(q, op.table, id)
      if ('del' in op) {
        // Deleting the vehicle supersedes even uncertain creates. If they made
        // it to D1, the delete cascades. Otherwise its tombstone stops them.
        if (op.table === 'vehicle') {
          queue = queue.filter((q) => !here(q) && !childOf(q, id))
        } else {
          op.beforeDelete = queue.filter((q) => here(q) && !q.phase && 'put' in q)
          queue = queue.filter((q) => !here(q) || q.phase)
        }
        queue.push(op)
      } else if (op.undo) {
        const cancelled = queue.findLast((q) => here(q) && 'del' in q)
        if (cancelled) queue = queue.filter((q) => q !== cancelled)
        if (cancelled?.phase) {
          // The delete might still arrive. Cancel it in the same transaction as Undo.
          op.cancelDelete = cancelled.op
          op.beforeDelete = cancelled.beforeDelete
        } else if (cancelled) {
          if (cancelled.beforeDelete) queue.push(...cancelled.beforeDelete)
          this.state = this.#confirmed
          this.#overlay(ordered(queue))
          continue
        }
        queue.push(op)
      } else {
        const previous = this.state.tables[op.table][id] as unknown as Loose | undefined
        op.fields = Object.entries(op.put)
          .filter(
            ([key, value]) => !previous || JSON.stringify(value) !== JSON.stringify(previous[key]),
          )
          .map(([key]) => key)
        queue.push(op)
      }
      this.#show(op)
    }
    queue = ordered(queue)
    // The queue first: if the phone runs out of room, this throws before anything
    // claims to be saved.
    try {
      this.#io.saveQueue(queue)
    } catch (error) {
      this.state = before
      throw error
    }
    this.queue = queue
    this.#tell()
  }

  discard(opId: string): void {
    if (this.syncing) return
    const target = this.queue.find((q) => q.op === opId && q.refused)
    if (!target) return
    const queue = this.queue.filter((q) => {
      if (target.refused === 'not_member') return garageOf(q) !== garageOf(target)
      if (q === target) return false
      return !(target.table === 'vehicle' && !target.baseRev && childOf(q, targetOf(target)))
    })
    this.#io.saveQueue(queue)
    this.queue = queue
    this.state = this.#confirmed
    this.#overlay()
    this.#tell()
  }

  retryWith(retry: () => void): () => void {
    this.#retry = retry
    return () => {
      clearTimeout(this.#timer)
      this.#retry = undefined
    }
  }

  /** Sends what is waiting, then fetches what is new. One at a time; asking again runs it again. */
  sync(): Promise<void> {
    if (this.#running) {
      this.#again = true
      return this.#running
    }
    clearTimeout(this.#timer)
    this.syncing = true
    this.#tell()
    this.#running = (async () => {
      try {
        do {
          this.#again = false
          await this.#push()
          await this.#pull()
        } while (this.#again)
        this.failed = false
        this.#delay = 2000
      } catch (error) {
        this.failed = true
        if (this.#retry) this.#timer = setTimeout(this.#retry, this.#delay)
        this.#delay = Math.min(60_000, this.#delay * 2)
        throw error
      } finally {
        this.#running = null
        this.syncing = false
        this.#tell()
      }
    })()
    return this.#running
  }

  async #push(): Promise<void> {
    const tried = new Set<string>()
    for (;;) {
      const pending = this.queue.filter((q) => q.refused !== 'not_member' && !tried.has(q.op))
      if (!pending.length) return
      const retry = pending.filter((q) => q.phase === 'sent')
      const batch = (retry.length ? retry : pending).slice(0, BATCH)
      // Undo may put earlier edits back at the front of this row's queue.
      // Resolve it before sending a correction made after the driver tapped Undo.
      const undo = batch.findIndex((q) => 'put' in q && q.undo && q.beforeDelete?.length)
      if (undo >= 0) batch.length = undo + 1
      const sending = new Set(batch.map((q) => q.op))
      const deletes = batch.filter((op) => 'del' in op)
      const frozen = this.queue.map((q): Pending => {
        if (!q.phase && 'put' in q) {
          const put = deletes.reduce((row, op) => letGo(row, q.table, op.table, op.del.id), q.put)
          if (put !== q.put) q = { ...q, put }
        }
        return sending.has(q.op) ? { ...q, phase: 'sent' } : q
      })
      this.#io.saveQueue(frozen)
      this.queue = frozen
      const request = frozen
        .filter((q) => sending.has(q.op))
        .map(({ phase: _, refused: _r, beforeDelete: _b, ...op }) => op)
      const results = await this.#io.push(request)
      const answered = new Map(results.map((r) => [r.op, r]))
      for (const op of batch) {
        const result = answered.get(op.op)
        if (!result || (result.ok && !result.rev)) throw new Error('Incomplete sync response')
        tried.add(op.op)
        if (!result.ok && !op.refused) this.onRefused?.({ code: result.code, table: op.table })
      }
      this.#acknowledge(request, answered)
    }
  }

  #acknowledge(request: Mutation[], answered: Map<string, MutationResult>): void {
    const visible = this.state
    this.state = this.#confirmed
    const revisions = { ...this.state.revisions }
    const departed = new Set<string>()
    for (const op of request) {
      const result = answered.get(op.op)
      if (result?.ok) {
        const key = `${op.table}:${targetOf(op)}`
        const pulled = this.state.through[garageOf(op)] ?? 0
        // A retry after rejoining may predate a correction, or even the
        // deletion of this row. Only D1's newly confirmed values belong here.
        if (!result.changed || result.rev <= Math.max(pulled, revisions[key] ?? 0)) continue
        if ('put' in op) {
          if (!result.row) continue
          this.#show({ table: op.table, op: op.op, put: result.row })
          revisions[key] = result.rev
        } else {
          this.#hide(op.table, op.del.id)
          delete revisions[key]
        }
      } else if (result?.code === 'not_member') departed.add(garageOf(op))
    }
    const snapshot = { ...this.state, revisions }
    this.state = visible
    const waiting: Pending[] = []
    for (const op of this.queue) {
      const result = answered.get(op.op)
      if (result?.ok) {
        // A live row made Undo a no-op. The edits hidden by its delete
        // still need to be sent separately, with their original field masks.
        if (!result.changed && 'put' in op && op.undo && op.beforeDelete) {
          const rev = revisions[`${op.table}:${op.put.id}`] ?? result.rev
          for (const edit of op.beforeDelete) waiting.push({ ...edit, baseRev: rev })
        }
        continue
      }
      if (departed.has(garageOf(op))) {
        // A previous attempt might already have succeeded. An invitation
        // back must retry that same id before sending any later correction.
        waiting.push({ ...op, refused: 'not_member' })
        continue
      }
      const pending = result ? { ...op, phase: undefined, refused: result.code } : op
      // A second edit may have been typed while its create was on the wire.
      const rev = revisions[`${op.table}:${targetOf(op)}`]
      waiting.push(
        !pending.phase && !pending.baseRev && rev ? { ...pending, baseRev: rev } : pending,
      )
    }
    this.#commit(snapshot, ordered(waiting))
  }

  #commit(snapshot: ReplicaState, queue: Pending[]): void {
    // A crash between these writes leaves the original request safe to retry.
    this.#io.saveState(snapshot)
    this.#io.saveQueue(queue)
    this.queue = queue
    this.#confirmed = snapshot
    this.state = snapshot
    this.#overlay()
    this.#tell()
  }

  async #pull(): Promise<void> {
    this.apply(await this.#io.pull(this.state.cursor))
  }

  apply(answer: SyncResponse): void {
    const visible = this.state
    this.state = this.#confirmed
    const revisions = { ...this.state.revisions }
    const mine = new Set(answer.garages.map((g) => g.id))
    const full = new Set(answer.full)
    for (const table of TABLE_NAMES) {
      const before = this.state.tables[table] as Record<string, Rows[TableName]>
      const incoming = (answer.rows[table] ?? []) as (Rows[TableName] & { rev: number })[]
      const leaves = (row: Rows[TableName]) => !mine.has(row.garage_id) || full.has(row.garage_id)
      const stays = Object.values(before).some(leaves)
        ? Object.fromEntries(Object.entries(before).filter(([, row]) => !leaves(row)))
        : before
      if (stays === before && incoming.length === 0) continue
      if (stays !== before)
        for (const id of Object.keys(before)) {
          if (!stays[id]) delete revisions[`${table}:${id}`]
        }
      const next = { ...stays }
      for (const { rev, ...row } of incoming) {
        revisions[`${table}:${row.id}`] = rev
        const { updated_at: _at, ...clean } = row as typeof row & { updated_at?: number }
        next[clean.id] = clean as Rows[TableName]
      }
      this.#set(table, next as never)
    }
    for (const { table, id } of answer.gone) {
      delete revisions[`${table}:${id}`]
      this.#hide(table, id)
    }
    this.state = {
      ...this.state,
      revisions,
      garages: answer.garages,
      cursor: answer.cursor,
      through: answer.through ?? {},
      syncedAt: Date.now(),
    }
    const snapshot = this.state
    this.state = visible
    const remaining = this.queue.map((q): Pending => {
      if (!mine.has(garageOf(q))) return { ...q, refused: 'not_member' }
      if (q.refused !== 'not_member') return q
      // A fresh invitation releases the saved changes on this very sync.
      if (this.syncing) this.#again = true
      return { ...q, refused: undefined }
    })
    this.#commit(snapshot, remaining)
  }
}

/**
 * One vehicle's entries, newest first. The same array until one of them changes,
 * so a fill on one car does not make every other car work out its figures again.
 */
export function groupEntries(
  entries: Record<string, Entry>,
  before: ReadonlyMap<string, Entry[]>,
): Map<string, Entry[]> {
  const groups = new Map<string, Entry[]>()
  for (const entry of Object.values(entries)) {
    const list = groups.get(entry.vehicle_id)
    if (list) list.push(entry)
    else groups.set(entry.vehicle_id, [entry])
  }
  for (const [vehicle, list] of groups) {
    list.sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1))
    const old = before.get(vehicle)
    if (old && old.length === list.length && old.every((e, i) => e === list[i])) {
      groups.set(vehicle, old)
    }
  }
  return groups
}
