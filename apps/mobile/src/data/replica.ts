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
 * - A row with a change still waiting is never overwritten by the server's copy.
 * - Two changes to one row become one, unless the first is already on its way.
 * - They are sent in an order the server can take: what was deleted, then each row
 *   after the ones it points at. Whatever pointed at something deleted lets go of it.
 * - A change the server refuses is dropped, said once, and everything is fetched
 *   again, so the phone never goes on showing something that is not there.
 */
export type Tables = { [T in TableName]: Record<string, Rows[T]> }

export interface ReplicaState {
  tables: Tables
  garages: GarageSummary[]
  cursor: string | null
  /** When the server last answered. Null until it has once. */
  syncedAt: number | null
}

export interface Refusal {
  code: MutationError
  table: TableName
}

interface ReplicaIo {
  push(ops: Mutation[]): Promise<MutationResult[]>
  pull(cursor: string | null): Promise<SyncResponse>
  /** `now` when it has to be on the disk before the queue is: see `#push`. */
  saveState(state: ReplicaState, now?: boolean): void
  saveQueue(queue: Mutation[]): void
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
  garages: [],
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

export class Replica {
  state: ReplicaState
  queue: Mutation[]
  syncing = false
  readonly #io: ReplicaIo
  readonly #listeners = new Set<() => void>()
  #sending = new Set<string>()
  #running: Promise<void> | null = null
  #again = false
  onRefused: ((refusal: Refusal) => void) | null = null

  constructor(io: ReplicaIo, state: ReplicaState, queue: Mutation[]) {
    this.#io = io
    this.state = state
    this.queue = queue
    // Closed between the two writes, the queue has changes the state does not.
    for (const op of queue) this.#show(op)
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

  #show(op: Mutation): void {
    if ('put' in op) {
      const rows = this.state.tables[op.table] as Record<string, Rows[TableName]>
      this.#set(op.table, { ...rows, [op.put.id]: op.put } as never)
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
    // The server deletes a vehicle's history with it, and lists only the vehicle.
    for (const child of ['entry', 'reminder', 'document', 'trip'] as const) {
      const rows = this.state.tables[child] as Record<string, { vehicle_id: string | null }>
      const kept = Object.fromEntries(Object.entries(rows).filter(([, r]) => r.vehicle_id !== id))
      if (Object.keys(kept).length !== Object.keys(rows).length) this.#set(child, kept as never)
    }
  }

  /** Saves a change here and queues it for the server. Never waits, never fails for want of signal. */
  write(
    changes: readonly (
      | { table: TableName; put: Rows[TableName] }
      | { table: TableName; del: { id: string; garage_id: string } }
    )[],
  ): void {
    let queue = [...this.queue]
    for (const change of changes) {
      const op = { op: newId(), ...change } as Mutation
      const id = targetOf(op)
      const unsent = (q: Mutation) => !this.#sending.has(q.op)
      if ('del' in op) {
        // What was waiting about it is moot, and so is the history of a vehicle that
        // goes with it: sent after the vehicle is gone, it would only be refused.
        const goes = (q: Mutation) =>
          same(q, op.table, id) ||
          (op.table === 'vehicle' &&
            'put' in q &&
            (q.put as { vehicle_id?: string | null }).vehicle_id === id)
        queue = queue
          .filter((q) => !(unsent(q) && goes(q)))
          .map((q) =>
            unsent(q) && 'put' in q
              ? ({ ...q, put: letGo(q.put, q.table, op.table, id) } as Mutation)
              : q,
          )
        queue.push(op)
      } else {
        const at = queue.findIndex((q) => same(q, op.table, id) && unsent(q))
        if (at === -1) queue.push(op)
        else queue[at] = op
      }
      this.#show(op)
    }
    queue = this.#inOrder(queue)
    // The queue first: if the phone runs out of room, this throws before anything
    // claims to be saved.
    this.#io.saveQueue(queue)
    this.queue = queue
    this.#io.saveState(this.state)
    this.#tell()
  }

  #inOrder(queue: Mutation[]): Mutation[] {
    const going = queue.filter((q) => this.#sending.has(q.op))
    const rest = queue.filter((q) => !this.#sending.has(q.op))
    const puts = rest.filter((q) => 'put' in q)
    return [
      ...going,
      ...rest.filter((q) => 'del' in q),
      ...ORDER.flatMap((table) => puts.filter((q) => q.table === table)),
    ]
  }

  /** Sends what is waiting, then fetches what is new. One at a time; asking again runs it again. */
  sync(): Promise<void> {
    if (this.#running) {
      this.#again = true
      return this.#running
    }
    this.syncing = true
    this.#tell()
    this.#running = (async () => {
      try {
        do {
          this.#again = false
          await this.#push()
          await this.#pull()
        } while (this.#again)
      } finally {
        this.#running = null
        this.#sending = new Set()
        this.syncing = false
        this.#tell()
      }
    })()
    return this.#running
  }

  async #push(): Promise<void> {
    while (this.queue.length) {
      const batch = this.queue.slice(0, BATCH)
      this.#sending = new Set(batch.map((op) => op.op))
      const results = await this.#io.push(batch)
      const answered = new Map(results.map((r) => [r.op, r]))
      let refused = false
      for (const op of batch) {
        const result = answered.get(op.op)
        if (result && !result.ok) {
          refused = true
          this.onRefused?.({ code: result.code, table: op.table })
        }
      }
      this.queue = this.queue.filter((op) => !this.#sending.has(op.op))
      this.#sending = new Set()
      if (refused) {
        // On the disk first. Closed between the two, the phone would otherwise keep
        // showing what was refused, with nothing left to say it has to ask again.
        this.state = { ...this.state, cursor: null }
        this.#io.saveState(this.state, true)
      }
      this.#io.saveQueue(this.queue)
      this.#tell()
    }
  }

  async #pull(): Promise<void> {
    this.apply(await this.#io.pull(this.state.cursor))
  }

  apply(answer: SyncResponse): void {
    const waiting = new Set(this.queue.map((op) => `${op.table}:${targetOf(op)}`))
    const mine = new Set(answer.garages.map((g) => g.id))
    const full = new Set(answer.full)
    for (const table of TABLE_NAMES) {
      const before = this.state.tables[table] as Record<string, Rows[TableName]>
      const incoming = (answer.rows[table] ?? []) as (Rows[TableName] & { rev: number })[]
      const leaves = (row: Rows[TableName]) =>
        !mine.has(row.garage_id) || (full.has(row.garage_id) && !waiting.has(`${table}:${row.id}`))
      const stays = Object.values(before).some(leaves)
        ? Object.fromEntries(Object.entries(before).filter(([, row]) => !leaves(row)))
        : before
      const fresh = incoming.filter((row) => !waiting.has(`${table}:${row.id}`))
      if (stays === before && fresh.length === 0) continue
      const next = { ...stays }
      for (const { rev: _rev, ...row } of fresh) {
        const { updated_at: _at, ...clean } = row as typeof row & { updated_at?: number }
        next[clean.id] = clean as Rows[TableName]
      }
      this.#set(table, next as never)
    }
    for (const { table, id } of answer.gone) {
      if (!waiting.has(`${table}:${id}`)) this.#hide(table, id)
    }
    this.state = {
      ...this.state,
      garages: answer.garages,
      cursor: answer.cursor,
      syncedAt: Date.now(),
    }
    this.#io.saveState(this.state)
    this.#tell()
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
