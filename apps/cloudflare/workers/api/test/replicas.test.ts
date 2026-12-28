import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Entry, Mutation, MutationResult } from '@kete/shared'
import { emptyState, type Pending, Replica } from '../../../../mobile/src/data/replica.ts'
import { fill, put, vehicle, world } from './fixture.ts'

for (const seed of [35, 41, 47, 70, 78, 83, 87, 99, 628, 7829]) {
  test(`three phones agree after going offline, losing replies and restarting (seed ${seed})`, async (t) => {
    let state = seed
    const roll = (n: number) => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      return Math.floor((state / 2 ** 32) * n)
    }
    function pick<T>(items: T[]): T {
      const item = items[roll(items.length)]
      assert(item !== undefined)
      return item
    }
    const account = await world(t).signIn()
    const v = vehicle(account.garage)
    const entries = Array.from({ length: 4 }, () => fill(v))
    await account.mutate(put('vehicle', v), ...entries.map((e) => put('entry', e)))

    // Replay accepted changes once in arrival order, even if the phone never
    // heard the answer. A successful undo only inserts a missing fill.
    const expected = new Map(entries.map((e) => [e.id, e]))
    const seen = new Set<string>()
    function accept(op: Mutation) {
      if (seen.has(op.op)) return
      seen.add(op.op)
      if ('del' in op) {
        expected.delete(op.del.id)
        return
      }
      const e = op.put as Entry
      const old = expected.get(e.id)
      if (!old) expected.set(e.id, e)
      else if (!op.undo) {
        const changed = Object.entries(e).filter(([key]) => op.fields?.includes(key))
        expected.set(e.id, { ...old, ...Object.fromEntries(changed) })
      }
    }

    const offline = new Error('connection lost')
    let lose: 'request' | 'answer' | 'pull' | undefined
    function phone() {
      let saved = emptyState()
      let queue: Pending[] = []
      const open = () =>
        new Replica(
          {
            async push(ops) {
              if (lose === 'request') throw offline
              const results: MutationResult[] = await account.mutate(...ops)
              for (const [index, op] of ops.entries()) {
                const result = results[index]
                assert.equal(result?.op, op.op)
                if (result?.ok) accept(op)
                else assert.equal(result?.code, 'conflict')
              }
              if (lose === 'answer') throw offline
              return results
            },
            async pull(cursor) {
              if (lose === 'pull') throw offline
              return (await account.sync(cursor ?? undefined)).body
            },
            saveState(snapshot) {
              saved = structuredClone(snapshot)
            },
            saveQueue(next) {
              queue = structuredClone(next)
            },
          },
          saved,
          queue,
        )
      return {
        replica: open(),
        restart() {
          this.replica = open()
        },
      }
    }
    const phones = [phone(), phone(), phone()]
    for (const p of phones) await p.replica.sync()
    // Undo every shared deletion eventually. No missing parent or tombstone
    // can then explain a change still waiting when everyone reconnects.
    const deleted = new Map<string, { phone: ReturnType<typeof phone>; entry: Entry }>()
    function undo(id: string) {
      const prior = deleted.get(id)
      assert(prior)
      prior.phone.replica.write([{ table: 'entry', put: prior.entry, undo: true }])
      deleted.delete(id)
    }
    for (let step = 0; step < 120; step++) {
      const p = pick(phones)
      const r = p.replica
      const action = roll(12)
      const e = r.state.tables.entry[pick(entries).id]
      if (action === 0) {
        const fresh = fill(v)
        entries.push(fresh)
        r.write([{ table: 'entry', put: fresh }])
      } else if (action <= 3 && e) {
        const edit = action === 1 ? { note: String(step) } : { amount_sen: 5000 + step }
        r.write([{ table: 'entry', put: { ...e, ...edit } }])
      } else if (action === 4 && e && !deleted.has(e.id)) {
        deleted.set(e.id, { phone: p, entry: e })
        r.write([{ table: 'entry', del: { id: e.id, garage_id: e.garage_id } }])
      } else if (action === 5 && deleted.size) {
        undo(pick([...deleted.keys()]))
      } else if (action === 6) {
        const before = r.state.tables
        p.restart()
        assert.deepEqual(p.replica.state.tables, before)
      } else {
        lose = (['request', 'answer', 'pull'] as const)[action - 7]
        try {
          await r.sync()
        } catch (error) {
          assert.equal(error, offline)
        }
      }
    }
    for (const id of deleted.keys()) undo(id)
    lose = undefined
    // Deliver the backlog, retry edits that arrived before an undo, then pull.
    for (let pass = 0; pass < 3; pass++) {
      for (const p of phones) await p.replica.sync()
    }
    const server = (await account.sync()).body.rows.entry
    assert.equal(expected.size, entries.length)
    const rows = Object.fromEntries(expected)
    assert.deepEqual(
      Object.fromEntries(
        server.map(
          ({ rev: _, updated_at: _at, ...e }: Entry & { rev: number; updated_at: number }) => [
            e.id,
            e,
          ],
        ),
      ),
      rows,
    )
    for (const p of phones) {
      p.restart()
      assert.deepEqual(p.replica.queue, [])
      assert.deepEqual(p.replica.state.tables.entry, rows)
    }
  })
}

test('an edit behind a lost answer cannot repeat the first edit over another phone’s correction', async (t) => {
  const a = await world(t).signIn()
  const v = vehicle(a.garage)
  const e = fill(v)
  await a.mutate(put('vehicle', v), put('entry', e))
  let lose = true
  const phone = new Replica(
    {
      async push(ops) {
        const results = await a.mutate(...ops)
        if (lose) throw new Error('lost answer')
        return results
      },
      pull: async (cursor) => (await a.sync(cursor ?? undefined)).body,
      saveState() {},
      saveQueue() {},
    },
    emptyState(),
    [],
  )
  await phone.sync()
  const edit = { ...e, amount_sen: 5000 }
  phone.write([{ table: 'entry', put: edit }])
  await assert.rejects(phone.sync(), /lost answer/)
  const { rev, updated_at: _, ...received } = (await a.sync()).body.rows.entry[0]
  assert.equal(received.amount_sen, 5000)
  await a.mutate({
    ...put('entry', { ...received, amount_sen: 5500 }),
    baseRev: rev,
    fields: ['amount_sen'],
  })
  phone.write([{ table: 'entry', put: { ...edit, note: 'Highway' } }])
  lose = false
  await phone.sync()
  assert.deepEqual(phone.state.tables.entry[e.id], { ...e, amount_sen: 5500, note: 'Highway' })
  assert.deepEqual(phone.queue, [])
})
