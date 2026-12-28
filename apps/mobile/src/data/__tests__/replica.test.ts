import {
  type Entry,
  type Mutation,
  type MutationResult,
  newId,
  type Person,
  type Rows,
  type SyncResponse,
  type Vehicle,
} from '@kete/shared'
import { emptyState, groupEntries, Replica } from '../replica'

const G = newId(1)
const garage = {
  id: G,
  name: 'Aina',
  owner_id: 'user',
  role: 'owner' as const,
  pro: false,
  members: [],
}
const car = (id: string, name = 'Myvi') =>
  ({ id, garage_id: G, name, sort: 0 }) as unknown as Vehicle
const fill = (id: string, vehicle: string, amount_sen = 6_000, at = 1) =>
  ({ id, garage_id: G, vehicle_id: vehicle, kind: 'fuel', at, amount_sen }) as unknown as Entry
const answer = (extra: Partial<SyncResponse> = {}): SyncResponse => ({
  cursor: 'c1',
  garages: [garage],
  rows: {},
  gone: [],
  full: [],
  ...extra,
})

const acceptedResult = (q: Mutation, rev: number): MutationResult => ({
  op: q.op,
  ok: true,
  changed: true,
  row: 'put' in q ? q.put : undefined,
  rev,
})

function world(
  options: {
    state?: ReturnType<typeof emptyState>
    queue?: Mutation[]
    refuse?: (op: Mutation) => boolean
  } = {},
) {
  const sent: Mutation[][] = []
  const saved: Mutation[][] = []
  const cursors: (string | null)[] = []
  let next = answer()
  let gate: Promise<void> | null = null
  const replica = new Replica(
    {
      push: async (ops) => {
        sent.push(ops)
        await gate
        return ops.map(
          (op): MutationResult =>
            options.refuse?.(op)
              ? { op: op.op, ok: false, code: 'invalid' }
              : acceptedResult(op, 3),
        )
      },
      pull: async (cursor) => {
        cursors.push(cursor)
        return next
      },
      saveQueue: (queue) => saved.push(queue),
      saveState: () => {},
    },
    options.state ?? emptyState(),
    options.queue ?? [],
  )
  return {
    replica,
    sent,
    saved,
    cursors,
    say: (value: SyncResponse) => {
      next = value
    },
    fail: () => {
      let fail = () => {}
      gate = new Promise((_, reject) => {
        fail = () => {
          gate = null
          reject(new Error('timeout'))
        }
      })
      return fail
    },
    hold: () => {
      let open = () => {}
      gate = new Promise((resolve) => {
        open = () => resolve()
      })
      return open
    },
  }
}

test('a change shows at once and is on the disk before anything is sent', () => {
  const { replica, sent, saved } = world()
  const id = newId()
  replica.write([{ table: 'entry', put: fill(id, 'v') }])
  expect(replica.state.tables.entry[id]?.amount_sen).toBe(6_000)
  expect(saved.at(-1)).toHaveLength(1)
  expect(sent).toHaveLength(0)
})

test('a phone with no room left does not say it saved', () => {
  const { replica } = world()
  const full = new Replica(
    {
      push: async () => [],
      pull: async () => answer(),
      saveQueue: () => {
        throw new Error('no space left')
      },
      saveState: () => undefined,
    },
    replica.state,
    [],
  )
  expect(() => full.write([{ table: 'entry', put: fill(newId(), 'v') }])).toThrow('no space')
  expect(full.queue).toHaveLength(0)
})

test('two changes to one row are sent as one, in the first one’s place', async () => {
  const { replica, sent } = world()
  const v = newId()
  const e = newId()
  replica.write([{ table: 'vehicle', put: car(v) }])
  replica.write([{ table: 'entry', put: fill(e, v) }])
  replica.write([{ table: 'vehicle', put: car(v, 'Kereta mak') }])
  await replica.sync()
  expect(sent).toHaveLength(1)
  expect(sent[0]?.map((op) => op.table)).toEqual(['vehicle', 'entry'])
  expect((sent[0]?.[0] as { put: Vehicle } | undefined)?.put.name).toBe('Kereta mak')
  expect(replica.queue).toHaveLength(0)
})

test('changed again while on its way, the newer one is still sent', async () => {
  const { replica, sent, hold } = world()
  const e = newId()
  const open = hold()
  replica.write([{ table: 'entry', put: fill(e, 'v', 6_000) }])
  const running = replica.sync()
  replica.write([{ table: 'entry', put: fill(e, 'v', 7_000) }])
  open()
  await running
  await replica.sync()
  const amounts = sent.flat().map((op) => ('put' in op ? (op.put as Entry).amount_sen : null))
  expect(amounts).toEqual([6_000, 7_000])
})

test('the server’s older copy does not undo what is still waiting', () => {
  const { replica } = world()
  const e = newId()
  replica.write([{ table: 'entry', put: fill(e, 'v', 7_000) }])
  const row = { ...fill(e, 'v', 6_000), rev: 1, updated_at: 1 }
  replica.apply(answer({ rows: { entry: [row] } as SyncResponse['rows'] }))
  expect(replica.state.tables.entry[e]?.amount_sen).toBe(7_000)
})

test('a refused change stays queued without stopping the pull', async () => {
  const { replica, cursors } = world({ refuse: () => true })
  const refused: string[] = []
  replica.onRefused = (r) => refused.push(r.code)
  replica.apply(answer({ cursor: 'c9' }))
  const e = newId()
  replica.write([{ table: 'entry', put: fill(e, 'v') }])
  await replica.sync()
  expect(refused).toEqual(['invalid'])
  expect(replica.queue).toMatchObject([{ refused: 'invalid' }])
  expect(cursors.at(-1)).toBe('c9')
})

test('a full answer replaces the garage, but keeps what has not been sent', () => {
  const { replica } = world()
  const [old, mine] = [newId(), newId()]
  replica.apply(
    answer({
      rows: { entry: [{ ...fill(old, 'v'), rev: 1, updated_at: 1 }] } as SyncResponse['rows'],
    }),
  )
  replica.write([{ table: 'entry', put: fill(mine, 'v') }])
  replica.apply(answer({ full: [G] }))
  expect(Object.keys(replica.state.tables.entry)).toEqual([mine])
})

test('leaving a garage takes its rows off the phone', () => {
  const { replica } = world()
  const v = newId()
  replica.apply(
    answer({ rows: { vehicle: [{ ...car(v), rev: 1, updated_at: 1 }] } as SyncResponse['rows'] }),
  )
  expect(replica.state.tables.vehicle[v]).toBeDefined()
  replica.apply(answer({ garages: [] }))
  expect(replica.state.tables.vehicle).toEqual({})
})

test('deleting a vehicle takes its history with it', () => {
  const { replica } = world()
  const v = newId()
  replica.write([{ table: 'vehicle', put: car(v) }])
  replica.write([{ table: 'entry', put: fill(newId(), v) }])
  replica.write([{ table: 'entry', put: fill(newId(), 'other') }])
  replica.write([{ table: 'vehicle', del: { id: v, garage_id: G } }])
  expect(Object.values(replica.state.tables.entry).map((e) => e.vehicle_id)).toEqual(['other'])
})

test('closed before it was sent, a change is still there next time', () => {
  const e = newId()
  const { replica } = world({ queue: [{ op: newId(), table: 'entry', put: fill(e, 'v') }] })
  expect(replica.state.tables.entry[e]).toBeDefined()
  expect(replica.queue).toHaveLength(1)
})

test('a fill on one car leaves the other car’s list alone', () => {
  const [a, b] = [fill(newId(), 'a', 1, 1), fill(newId(), 'b', 1, 1)]
  const first = groupEntries({ [a.id]: a, [b.id]: b }, new Map())
  const c = fill(newId(), 'b', 1, 2)
  const second = groupEntries({ [a.id]: a, [b.id]: b, [c.id]: c }, first)
  expect(second.get('a')).toBe(first.get('a'))
  expect(second.get('b')?.map((e) => e.id)).toEqual([c.id, b.id])
})

test('a vehicle deleted before it was sent takes its unsent history with it', async () => {
  const { replica, sent } = world()
  const v = newId()
  replica.write([{ table: 'vehicle', put: car(v) }])
  replica.write([{ table: 'entry', put: fill(newId(), v) }])
  replica.write([{ table: 'vehicle', del: { id: v, garage_id: G } }])
  await replica.sync()
  expect(sent.flat().map((op) => ('del' in op ? `del ${op.table}` : `put ${op.table}`))).toEqual([
    'del vehicle',
  ])
})

test('a refusal is remembered even if the app closes before it can ask again', async () => {
  const { replica, saved } = world({ refuse: () => true })
  replica.apply(answer({ cursor: 'c9' }))
  replica.write([{ table: 'entry', put: fill(newId(), 'v') }])
  await replica.sync()
  expect(saved.at(-1)).toMatchObject([{ refused: 'invalid' }])
})

test('a driver deleted before being sent is taken off the fills that named them', async () => {
  const { replica, sent } = world()
  const p = newId()
  const e = newId()
  const person = { id: p, garage_id: G, name: 'Faiz' } as unknown as Person
  replica.write([{ table: 'person', put: person }])
  replica.write([{ table: 'entry', put: { ...fill(e, 'v'), person_id: p } }])
  replica.write([{ table: 'person', del: { id: p, garage_id: G } }])
  expect(replica.state.tables.entry[e]?.person_id).toBeNull()
  await replica.sync()
  const put = sent.flat().find((op) => 'put' in op) as { put: Entry }
  expect(put.put.person_id).toBeNull()
})

test('a fill that names a driver added later is sent after that driver', async () => {
  const { replica, sent } = world()
  const p = newId()
  const e = newId()
  replica.write([{ table: 'entry', put: fill(e, 'v') }])
  replica.write([{ table: 'person', put: { id: p, garage_id: G } as unknown as Person }])
  replica.write([{ table: 'entry', put: { ...fill(e, 'v'), person_id: p } }])
  await replica.sync()
  expect(sent.flat().map((op) => op.table)).toEqual(['person', 'entry'])
})

test('a failed push cannot put RM55 after RM60', async () => {
  const { replica, sent, fail } = world()
  const id = newId()
  const edit = (amount: number) => replica.write([{ table: 'entry', put: fill(id, 'v', amount) }])
  edit(5000)
  const reject = fail()
  const sending = replica.sync()
  edit(5500)
  reject()
  await expect(sending).rejects.toThrow('timeout')
  edit(6000)
  expect(replica.queue).toMatchObject([
    { phase: 'sent', put: { amount_sen: 5000 } },
    { put: { amount_sen: 6000 } },
  ])
  await replica.sync()
  expect(sent.at(-1)).toMatchObject([{ put: { amount_sen: 6000 } }])
})

test('the server revision and only the fields edited survive coalescing and restart', () => {
  const { replica, saved } = world()
  const v = car(newId())
  replica.apply(answer({ rows: { vehicle: [{ ...v, rev: 9, updated_at: 0 }] } }))
  replica.write([{ table: 'vehicle', put: { ...v, name: 'Biru' } }])
  replica.write([{ table: 'vehicle', put: { ...v, name: 'Biru', sort: 3 } }])
  expect(world({ queue: saved.at(-1) }).replica.queue).toMatchObject([
    { baseRev: 9, fields: ['name', 'sort'] },
  ])
})

test('a refused vehicle and its fills stay through a full pull and restart and can be retried', async () => {
  const { replica, saved, say } = world({ refuse: () => true })
  const v = newId()
  const e = newId()
  replica.write([
    { table: 'vehicle', put: car(v) },
    { table: 'entry', put: fill(e, v) },
  ])
  say(answer({ full: [G] }))
  await replica.sync()
  const next = world({ queue: saved.at(-1) })
  expect(next.replica.state.tables.entry[e]).toBeDefined()
  expect(next.replica.queue).toHaveLength(2)
  await next.replica.sync()
  expect(next.sent).toHaveLength(0)
  next.replica.retryRefused(G)
  await next.replica.sync()
  expect(next.sent.flat().map((o) => o.table)).toEqual(['vehicle', 'entry'])
  expect(next.replica.queue).toHaveLength(0)
})

test('a failed first pull reports the failure, backs off and clears it on success', async () => {
  jest.useFakeTimers()
  try {
    let calls = 0
    const replica = new Replica(
      {
        push: async () => [],
        saveState: () => {},
        saveQueue: () => {},
        pull: async () => {
          if (++calls < 3) throw new Error('down')
          return answer()
        },
      },
      emptyState(),
      [],
    )
    const stop = replica.retryWith(() => void replica.sync().catch(() => {}))
    await expect(replica.sync()).rejects.toThrow('down')
    expect(replica.failed).toBe(true)
    await jest.advanceTimersByTimeAsync(2000)
    expect(calls).toBe(2)
    await jest.advanceTimersByTimeAsync(3999)
    expect(calls).toBe(2)
    await jest.advanceTimersByTimeAsync(1)
    expect(replica.failed).toBe(false)
    expect(replica.state.syncedAt).not.toBeNull()
    stop()
  } finally {
    jest.useRealTimers()
  }
})

test('discarding a refused vehicle removes only its own unsent history', async () => {
  const { replica, sent } = world({ refuse: () => true })
  const v = newId()
  replica.write([
    { table: 'vehicle', put: car(v) },
    { table: 'entry', put: fill(newId(), v) },
    { table: 'entry', put: fill(newId(), 'other') },
  ])
  await replica.sync()
  replica.discard(replica.queue[0]?.op ?? '')
  expect(replica.queue).toHaveLength(1)
  expect(Object.values(replica.state.tables.entry).map((e) => e.vehicle_id)).toEqual(['other'])
  expect(sent).toHaveLength(1)
})

test('a pull updates untouched fields under a pending edit and respects deletion', () => {
  const { replica } = world()
  const v = car(newId())
  replica.apply(answer({ rows: { vehicle: [{ ...v, rev: 2, updated_at: 1 }] } }))
  replica.write([{ table: 'vehicle', put: { ...v, name: 'Biru' } }])
  replica.apply(answer({ rows: { vehicle: [{ ...v, sort: 5, rev: 3, updated_at: 2 }] } }))
  expect(replica.state.tables.vehicle[v.id]).toMatchObject({ name: 'Biru', sort: 5 })
  replica.apply(answer({ gone: [{ table: 'vehicle', id: v.id, garage_id: G }] }))
  expect(replica.state.tables.vehicle[v.id]).toBeUndefined()
  expect(replica.queue).toHaveLength(1)
})

test('an accepted fill stays on disk through a failed pull until its snapshot is safe', async () => {
  let queue: Mutation[] = []
  let state = emptyState()
  const e = fill(newId(), 'v')
  const replica = new Replica(
    {
      push: async (ops) => ops.map((q) => acceptedResult(q, 3)),
      pull: async () => {
        throw new Error('down')
      },
      saveState: (next) => {
        state = next
      },
      saveQueue: (ops) => {
        queue = ops
      },
    },
    emptyState(),
    [],
  )
  replica.write([{ table: 'entry', put: e }])
  await expect(replica.sync()).rejects.toThrow('down')
  const next = world({ queue, state })
  expect(next.replica.state.tables.entry[e.id]).toEqual(e)
  next.say(answer({ rows: { entry: [{ ...e, rev: 3, updated_at: 2 }] } }))
  await next.replica.sync()
  expect(next.sent).toHaveLength(0)
  expect(next.replica.queue).toHaveLength(0)
})

test('a delete during a failed send cancels the whole vehicle including in-flight children', async () => {
  const { replica, fail, saved } = world()
  const v = car(newId())
  replica.write([
    { table: 'vehicle', put: v },
    { table: 'entry', put: fill(newId(), v.id) },
  ])
  const reject = fail()
  const sending = replica.sync()
  replica.write([{ table: 'vehicle', del: { id: v.id, garage_id: G } }])
  reject()
  await expect(sending).rejects.toThrow('timeout')
  const next = world({ queue: saved.at(-1) })
  await next.replica.sync()
  expect(next.sent.flat()).toMatchObject([{ del: { id: v.id } }])
})

test('a lost answer freezes the original id and fields even through a restart', async () => {
  const { replica, fail, saved, sent } = world()
  const v = car(newId())
  replica.apply(answer({ rows: { vehicle: [{ ...v, rev: 2, updated_at: 1 }] } }))
  replica.write([{ table: 'vehicle', put: { ...v, name: 'Biru' } }])
  const reject = fail()
  const sending = replica.sync()
  const next = world({ queue: saved.at(-1) })
  reject()
  await expect(sending).rejects.toThrow('timeout')
  next.replica.write([{ table: 'vehicle', put: { ...v, name: 'Biru', sort: 4 } }])
  await next.replica.sync()
  expect(next.sent.flat()[0]).toEqual(sent.flat()[0])
  expect(next.sent.flat()[1]).toMatchObject({ fields: ['sort'] })
})

test('undo of an unsent delete cancels it without rewriting the live fill', async () => {
  const { replica, sent } = world()
  const e = fill(newId(), 'v')
  replica.apply(answer({ rows: { entry: [{ ...e, rev: 2, updated_at: 1 }] } }))
  replica.write([{ table: 'entry', del: { id: e.id, garage_id: G } }])
  replica.write([{ table: 'entry', put: e, undo: true }])
  expect(replica.state.tables.entry[e.id]).toEqual(e)
  await replica.sync()
  expect(sent).toHaveLength(0)
})

test('a departure stops retries and one discard clears only that garage', async () => {
  const { replica, say, sent } = world()
  const own = newId()
  replica.write([
    { table: 'vehicle', put: car(newId()) },
    { table: 'entry', put: fill(newId(), 'v') },
  ])
  const left = answer({ garages: [{ ...garage, id: own }] })
  replica.apply(left)
  say(left)
  await replica.sync()
  expect(sent).toHaveLength(0)
  expect(replica.queue).toHaveLength(2)
  replica.write([{ table: 'vehicle', put: { ...car(newId()), garage_id: own } }])
  replica.discard(replica.queue.find((q) => q.refused === 'not_member')?.op ?? '')
  expect(replica.queue).toMatchObject([{ put: { garage_id: own } }])
})

test('cancelling a second delete keeps both a pending undo and its correction', async () => {
  const { replica, sent } = world()
  const e = fill(newId(), 'v')
  replica.apply(answer({ rows: { entry: [{ ...e, rev: 2, updated_at: 1 }] } }))
  const remove = () => replica.write([{ table: 'entry', del: { id: e.id, garage_id: G } }])
  remove()
  await replica.sync()
  replica.write([{ table: 'entry', put: e, undo: true }])
  const edited = { ...e, amount_sen: 6500 }
  replica.write([{ table: 'entry', put: edited }])
  remove()
  replica.write([{ table: 'entry', put: edited, undo: true }])
  await replica.sync()
  expect(sent.at(-1)).toMatchObject([{ undo: true }, { fields: ['amount_sen'] }])
})

test('cancelling a delete keeps a pending paper linked to the entry', () => {
  const { replica } = world()
  const e = fill(newId(), 'v')
  const paper = { id: newId(), garage_id: G, entry_id: e.id } as Rows['document']
  replica.write([
    { table: 'entry', put: e },
    { table: 'document', put: paper },
  ])
  replica.write([{ table: 'entry', del: { id: e.id, garage_id: G } }])
  expect(replica.state.tables.document[paper.id]?.entry_id).toBeNull()
  replica.write([{ table: 'entry', put: e, undo: true }])
  expect(replica.state.tables.document[paper.id]?.entry_id).toBe(e.id)
})

test('a long pull outage keeps one confirmed row, no queue and the old cursor', async () => {
  let revision = 3
  let disk = emptyState()
  let queue: Mutation[] = []
  const replica = new Replica(
    {
      push: async (ops) => ops.map((q) => acceptedResult(q, ++revision)),
      pull: async () => {
        throw new Error('down')
      },
      saveState: (s) => {
        disk = s
      },
      saveQueue: (q) => {
        queue = q
      },
    },
    emptyState(),
    [],
  )
  replica.apply(answer({ cursor: 'old' }))
  const id = newId()
  for (let i = 1; i <= 40; i++) {
    replica.write([{ table: 'entry', put: fill(id, 'v', i) }])
    await expect(replica.sync()).rejects.toThrow('down')
  }
  expect(queue.length).toBe(0)
  expect(disk.cursor).toBe('old')
  expect(disk.revisions[`entry:${id}`]).toBe(43)
  expect(disk.tables.entry[id]?.amount_sen).toBe(40)
})

test('an invitation back releases and sends that garage’s changes with the same ids', async () => {
  const { replica, sent, say } = world()
  const e = fill(newId(), 'v')
  replica.write([{ table: 'entry', put: e }])
  const id = replica.queue[0]?.op
  replica.apply(answer({ garages: [] }))
  say(answer({ full: [G] }))
  await replica.sync()
  expect(sent.flat()).toMatchObject([{ op: id, put: e }])
  expect(replica.queue).toEqual([])
})

test('discarding a refused unarchive before the first pull keeps the vehicle’s waiting fill', async () => {
  let accepted = true
  const replica = new Replica(
    {
      push: async (ops) =>
        ops.map((q) =>
          accepted ? acceptedResult(q, 9) : { op: q.op, ok: false, code: 'vehicle_limit' },
        ),
      pull: async () => {
        throw new Error('down')
      },
      saveState() {},
      saveQueue() {},
    },
    emptyState(),
    [],
  )
  const v = { ...car(newId()), archived_at: 123 }
  replica.write([{ table: 'vehicle', put: v }])
  await expect(replica.sync()).rejects.toThrow('down')
  accepted = false
  const e = fill(newId(), v.id)
  replica.write([
    { table: 'vehicle', put: { ...v, archived_at: null } },
    { table: 'entry', put: e },
  ])
  await expect(replica.sync()).rejects.toThrow('down')
  replica.discard(replica.queue.find((q) => q.refused)?.op ?? '')
  expect(replica.state.tables.entry[e.id]).toEqual(e)
  expect(replica.queue).toMatchObject([{ put: e }])
})

test('an edit behind an in-flight create gets the accepted revision', async () => {
  const { replica, hold, sent, say } = world()
  const v = car(newId())
  replica.write([{ table: 'vehicle', put: v }])
  const release = hold()
  const sending = replica.sync()
  replica.write([{ table: 'vehicle', put: { ...v, sort: 3 } }])
  release()
  say(answer({ rows: { vehicle: [{ ...v, sort: 3, rev: 5, updated_at: 1 }] } }))
  await sending
  expect(sent.flat()[1]?.baseRev).toBeGreaterThan(0)
})

test('an edit after acceptance during a failed pull hides on deletion and overlays only its own fields', async () => {
  const v = car(newId())
  const replica = new Replica(
    {
      push: async (ops) => ops.map((q) => acceptedResult(q, 7)),
      pull: async () => {
        throw new Error('down')
      },
      saveState() {},
      saveQueue() {},
    },
    emptyState(),
    [],
  )
  replica.apply(answer())
  replica.write([{ table: 'vehicle', put: v }])
  await expect(replica.sync()).rejects.toThrow('down')
  replica.write([{ table: 'vehicle', put: { ...v, sort: 4 } }])
  replica.apply(answer({ rows: { vehicle: [{ ...v, name: 'Biru', rev: 8, updated_at: 1 }] } }))
  expect(replica.state.tables.vehicle[v.id]).toMatchObject({ name: 'Biru', sort: 4 })
  replica.apply(answer({ gone: [{ table: 'vehicle', id: v.id, garage_id: G }] }))
  expect(replica.state.tables.vehicle[v.id]).toBeUndefined()
})

test.each(['later pull', 'later row'] as const)(
  'an older receipt cannot replace a %s',
  async (later) => {
    const e = fill(newId(), 'v', 7000)
    const corrected = { ...e, amount_sen: 8000 }
    const state = emptyState()
    state.garages = [garage]
    state.syncedAt = 1
    state.through = { [G]: later === 'later pull' ? 7 : 2 }
    if (later === 'later row') {
      state.tables.entry[e.id] = corrected
      state.revisions[`entry:${e.id}`] = 7
    }
    const pending = {
      table: 'entry' as const,
      put: e,
      phase: 'sent' as const,
      op: newId(),
      baseRev: 2,
    }
    const replica = new Replica(
      {
        push: async () => [{ op: pending.op, ok: true, rev: 5, changed: true, row: e }],
        pull: async () => {
          throw new Error('down')
        },
        saveState() {},
        saveQueue() {},
      },
      state,
      [pending],
    )
    await expect(replica.sync()).rejects.toThrow('down')
    expect(replica.queue).toEqual([])
    expect(replica.state.tables.entry[e.id]).toEqual(later === 'later row' ? corrected : undefined)
  },
)

test('a lost delete receipt cannot hide a row restored before rejoining', async () => {
  const e = fill(newId(), 'v', 7000)
  const state = emptyState()
  state.garages = [garage]
  state.syncedAt = 1
  state.through = { [G]: 10 }
  state.tables.entry[e.id] = e
  state.revisions[`entry:${e.id}`] = 8
  const pending = {
    table: 'entry' as const,
    del: { id: e.id, garage_id: G },
    phase: 'sent' as const,
    op: newId(),
  }
  const replica = new Replica(
    {
      push: async () => [{ op: pending.op, ok: true, rev: 5, changed: true }],
      pull: async () => {
        throw new Error('down')
      },
      saveState() {},
      saveQueue() {},
    },
    state,
    [pending],
  )
  await expect(replica.sync()).rejects.toThrow('down')
  expect(replica.queue).toEqual([])
  expect(replica.state.tables.entry[e.id]).toEqual(e)
})

test('a move, delete and replacement are delivered in order even across pushes', async () => {
  const { replica, sent } = world()
  const old = car(newId())
  const other = car(newId())
  const next = car(newId())
  const e = fill(newId(), old.id)
  replica.apply(
    answer({
      rows: {
        vehicle: [old, other].map((v) => ({ ...v, rev: 1, updated_at: 1 })),
        entry: [{ ...e, rev: 2, updated_at: 1 }],
      },
    }),
  )
  replica.write([
    { table: 'entry', put: { ...e, vehicle_id: other.id } },
    { table: 'vehicle', del: { id: old.id, garage_id: G } },
    { table: 'vehicle', put: next },
  ])
  await replica.sync()
  expect(sent.flat().map((op) => ('put' in op ? op.put.id : op.del.id))).toEqual([
    e.id,
    old.id,
    next.id,
  ])
})
