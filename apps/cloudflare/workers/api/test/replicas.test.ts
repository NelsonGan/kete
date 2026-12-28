import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  type Entry,
  type Mutation,
  type SyncResponse,
  TABLE_NAMES,
  type Vehicle,
} from '@kete/shared'
import { emptyState, type Pending, Replica } from '../../../../mobile/src/data/replica.ts'
import { fill, put, vehicle, world } from './fixture.ts'

const seeds = [35, 41, 47, 70, 78, 83, 87, 99, 628, 7829]
for (const seed of seeds) {
  test(`three phones converge on the drivers’ edits after outages and restarts (seed ${seed})`, async (t) => {
    let state = seed
    function pick<T>(items: readonly T[]): T {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      const item = items[Math.floor((state / 2 ** 32) * items.length)]
      assert(item !== undefined)
      return item
    }
    const w = world(t)
    const owner = await w.signIn()
    const member = await w.signIn('faiz@example.test')
    w.app
      .prepare('INSERT INTO subscription (user_id, is_pro, checked_at) VALUES (?, 1, ?)')
      .run(owner.userId, Date.now())
    async function invite() {
      const link = await w.call('POST', `/v1/garages/${owner.garage}/invite`, {
        token: owner.token,
      })
      const code = link.body.url.split('/join/')[1]
      const joined = await w.call('POST', `/v1/invites/${code}/accept`, { token: member.token })
      assert.equal(joined.status, 200)
    }
    await invite()
    const car = vehicle(owner.garage)
    const fills = Array.from({ length: 4 }, () => fill(car))
    await owner.mutate(put('vehicle', car), ...fills.map((e) => put('entry', e)))

    // This model sees the driver's actions and the order of delivery only.
    // It never reads the replica's queue, field masks, requests or receipts.
    const vehicles: Record<string, Vehicle> = { [car.id]: car }
    const entries: Record<string, Entry> = Object.fromEntries(
      fills.map((e) => [e.id, structuredClone(e)]),
    )
    const offline = new Error('connection lost')
    type Loss = 'request' | 'answer' | 'pull'
    let serial = 0
    function phone(account = owner) {
      let saved = emptyState()
      let queue: Pending[] = []
      let loss: Loss | undefined
      let onPush: (() => void) | undefined
      let onPull: (() => void) | undefined
      const open = () =>
        new Replica(
          {
            async push(ops) {
              const write = onPush
              onPush = undefined
              write?.()
              if (loss === 'request') throw offline
              const results = await account.mutate(...ops)
              if (loss === 'answer') throw offline
              return results
            },
            async pull(cursor) {
              const answer = (await account.sync(cursor ?? undefined)).body
              const write = onPull
              onPull = undefined
              write?.()
              if (loss === 'pull') throw offline
              return answer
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
      let r = open()
      const intents: (() => void)[] = []
      return {
        get replica() {
          return r
        },
        async checkConfirmed() {
          const server: SyncResponse = (await account.sync()).body
          for (const table of TABLE_NAMES) {
            const rows = (server.rows[table] ?? []).map(({ rev, updated_at: _at, ...row }) => {
              assert.equal(saved.revisions[`${table}:${row.id}`], rev, `${table} revision`)
              return [row.id, row]
            })
            assert.deepEqual(saved.tables[table], Object.fromEntries(rows), `confirmed ${table}`)
          }
          // The model records the last intent per field in delivery order. At
          // settlement every one must have landed, with no outstanding refusals.
          assert.deepEqual(r.queue, [])
          assert.deepEqual(r.state.tables.entry, entries)
          assert.deepEqual(r.state.tables.vehicle, vehicles)
        },
        async removed() {
          loss = undefined
          await r.sync()
          assert(r.queue.length)
          assert(r.queue.every((q) => q.refused === 'not_member'))
        },
        restart() {
          const before = r.state.tables
          r = open()
          assert.deepEqual(r.state.tables, before)
        },
        edit(id: string, field = pick(['note', 'amount_sen'] as const)) {
          const current = r.state.tables.entry[id]
          assert(current)
          const change =
            field === 'note' ? { note: String(++serial) } : { amount_sen: 5000 + ++serial }
          r.write([{ table: 'entry', put: { ...current, ...change } }])
          intents.push(() => Object.assign(entries[id], change))
        },
        async sync(lose?: Loss, during?: { push?: () => void; pull?: () => void }) {
          loss = lose
          onPush = during?.push
          onPull = during?.pull
          const sending = intents.splice(0)
          try {
            await r.sync()
          } catch (error) {
            assert.equal(error, offline)
          }
          if (lose === 'request') intents.unshift(...sending)
          else for (const intent of sending) intent()
          assert(!onPush && !onPull)
        },
      }
    }
    const guest = phone(member)
    const phones = [guest, phone(), phone()]
    for (const p of phones) await p.sync()

    async function checkServer() {
      const server = (await owner.sync()).body.rows
      for (const [table, expected] of [
        ['entry', entries],
        ['vehicle', vehicles],
      ] as const) {
        const actual = server[table].map(
          ({
            rev: _,
            updated_at: _at,
            ...row
          }: {
            id: string
            rev: number
            updated_at: number
          }) => [row.id, row],
        )
        assert.deepEqual(Object.fromEntries(actual), expected)
      }
    }
    const outages = ['request', 'answer', 'pull'] as const
    for (let round = 0; round < 12; round++) {
      const a = pick(phones)
      const b = pick(phones.filter((p) => p !== a))
      const id = pick(fills).id
      const field = pick(['note', 'amount_sen'] as const)
      a.edit(id, field)
      a.edit(pick(fills).id)
      await a.sync(pick(outages))
      a.restart()
      b.edit(id, field)
      await b.sync()
      a.edit(id, field === 'note' ? 'amount_sen' : 'note')
      await a.sync(undefined, {
        push: () => a.edit(pick(fills).id),
        pull: () => a.edit(pick(fills).id),
      })
      a.restart()
      await a.sync()
      // Sometimes a delete reaches D1, sometimes only the driver sees it.
      // An edit made elsewhere must survive cancellation of a local delete.
      if (round % 3 === 0) {
        const e = structuredClone(entries[id])
        assert(e)
        assert.deepEqual(a.replica.state.tables.entry[id], e)
        const loss = pick(['offline', ...outages] as const)
        a.replica.write([{ table: 'entry', del: { id, garage_id: owner.garage } }])
        if (loss !== 'offline') await a.sync(loss)
        if (loss === 'request' || loss === 'offline') {
          b.edit(id)
          await b.sync()
        } else delete entries[id]
        a.restart()
        a.replica.write([{ table: 'entry', put: e, undo: true }])
        entries[id] ??= structuredClone(e)
        await a.sync()
      }
      if (round % 3 === 1) {
        const v = vehicle(owner.garage)
        const children = Array.from({ length: pick([1, 2, 3]) }, () => fill(v))
        a.replica.write([
          { table: 'vehicle', put: v },
          ...children.map((put) => ({ table: 'entry' as const, put })),
        ])
        const keep = pick([true, false])
        const change = () => {
          if (keep) {
            const archived = { ...v, archived_at: 1800000000000 + round }
            a.replica.write([{ table: 'vehicle', put: archived }])
            vehicles[v.id] = archived
            for (const e of children) entries[e.id] = e
          } else a.replica.write([{ table: 'vehicle', del: { id: v.id, garage_id: owner.garage } }])
        }
        await a.sync(pick(outages), { push: change })
        a.restart()
        await a.sync()
      }
      if (round % 3 === 2) {
        // An offline fill may be deleted and restored before its first upload.
        const fresh = fill(car)
        a.replica.write([{ table: 'entry', put: fresh }])
        a.replica.write([{ table: 'entry', del: { id: fresh.id, garage_id: owner.garage } }])
        if (pick([true, false])) await a.sync(pick(outages))
        a.restart()
        a.replica.write([{ table: 'entry', put: fresh, undo: true }])
        entries[fresh.id] = structuredClone(fresh)
        await a.sync()
        fills.push(fresh)
        for (const p of phones) await p.sync()
      }
      if (round === 5) {
        const action = pick(['correct', 'edit again', 'delete'] as const)
        guest.edit(id, 'amount_sen')
        await guest.sync('answer')
        guest.restart()
        if (action === 'edit again') guest.edit(id, 'note')
        const away = await w.call(
          'DELETE',
          `/v1/garages/${owner.garage}/members/${member.userId}`,
          { token: owner.token },
        )
        assert.equal(away.status, 200)
        await guest.removed()
        guest.restart()
        assert(!guest.replica.state.tables.vehicle[car.id])
        const host = pick(phones.slice(1))
        if (action === 'delete') {
          host.replica.write([{ table: 'entry', del: { id, garage_id: owner.garage } }])
          fills.splice(
            fills.findIndex((e) => e.id === id),
            1,
          )
          delete entries[id]
        } else host.edit(id, 'amount_sen')
        await host.sync()
        await invite()
        await guest.sync()
        assert.deepEqual(guest.replica.queue, [])
      }
      if (round === 2 || round === 8) {
        // Edit, delete, undo with no successful sync between the three taps.
        const prior = entries[id]
        assert(prior)
        const edit = { ...prior, amount_sen: 7000 + ++serial }
        a.replica.write([{ table: 'entry', put: edit }])
        const editLoss = pick(['offline', 'request', 'answer'] as const)
        if (editLoss !== 'offline') await a.sync(editLoss)
        a.replica.write([{ table: 'entry', del: { id, garage_id: owner.garage } }])
        const deleteLoss = pick(['offline', ...outages] as const)
        if (deleteLoss !== 'offline') await a.sync(deleteLoss)
        a.restart()
        a.replica.write([{ table: 'entry', put: edit, undo: true }])
        entries[id] = structuredClone(edit)
        if (round === 8) a.edit(id, 'amount_sen')
        await a.sync(pick(outages))
        a.restart()
        await a.sync()
      }
      // Check before another edit can accidentally hide a lost change.
      for (const p of phones) await p.sync()
      await checkServer()
      for (const p of phones) {
        p.restart()
        await p.checkConfirmed()
      }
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

test('undo cancels a lost delete without erasing a correction, even if the delete arrives late', async (t) => {
  const a = await world(t).signIn()
  const v = vehicle(a.garage)
  const e = fill(v)
  await a.mutate(put('vehicle', v), put('entry', e))
  let lost: Mutation[] = []
  const phone = new Replica(
    {
      push: async (ops) => {
        if (!lost.length) {
          lost = ops
          throw new Error('lost delete')
        }
        return a.mutate(...ops)
      },
      pull: async (cursor) => (await a.sync(cursor ?? undefined)).body,
      saveState() {},
      saveQueue() {},
    },
    emptyState(),
    [],
  )
  await phone.sync()
  phone.write([{ table: 'entry', del: { id: e.id, garage_id: a.garage } }])
  await assert.rejects(phone.sync(), /lost delete/)
  await a.mutate(put('entry', { ...e, note: 'corrected' }))
  phone.write([{ table: 'entry', put: e, undo: true }])
  await phone.sync()
  await a.mutate(...lost)
  assert.equal((await a.sync()).body.rows.entry[0]?.note, 'corrected')
  assert.deepEqual(phone.queue, [])
})

test('a lost receipt gives the original revision again after a crash and a later edit', async (t) => {
  const a = await world(t).signIn()
  const v = vehicle(a.garage)
  const first = put('vehicle', v)
  const [result] = await a.mutate(first)
  const rev = (await a.sync()).body.rows.vehicle[0].rev
  assert.deepEqual(result, { op: first.op, ok: true, rev, changed: true, row: v })
  await a.mutate(put('vehicle', { ...v, name: 'Biru' }))
  assert.deepEqual(await a.mutate(first), [{ op: first.op, ok: true, rev, changed: true }])
  assert.equal((await a.sync()).body.rows.vehicle[0].name, 'Biru')
})

for (const crash of ['snapshot', 'queue']) {
  test(`a restart while saving the ${crash} retries the original op and keeps a correction`, async (t) => {
    const a = await world(t).signIn()
    const v = vehicle(a.garage)
    let saved = emptyState()
    let queue: Pending[] = []
    let interrupted = true
    const answers: number[] = []
    const requests: Mutation[][] = []
    const open = () =>
      new Replica(
        {
          async push(ops) {
            requests.push(ops)
            const result = await a.mutate(...ops)
            answers.push(result[0].rev)
            return result
          },
          pull: async (cursor) => (await a.sync(cursor ?? undefined)).body,
          saveState(next) {
            if (interrupted && crash === 'snapshot') throw new Error('crash')
            saved = structuredClone(next)
          },
          saveQueue(next) {
            if (interrupted && crash === 'queue' && !next.length) throw new Error('crash')
            queue = structuredClone(next)
          },
        },
        saved,
        queue,
      )
    const phone = open()
    phone.write([{ table: 'vehicle', put: v }])
    await assert.rejects(phone.sync(), /crash/)
    await a.mutate(put('vehicle', { ...v, name: 'Biru' }))
    interrupted = false
    const restarted = open()
    assert.deepEqual(restarted.state.tables.vehicle[v.id], v)
    await restarted.sync()
    assert.equal(requests.length, 2)
    assert.deepEqual(requests[1], requests[0])
    assert.equal(answers[1], answers[0])
    assert.equal(restarted.state.tables.vehicle[v.id]?.name, 'Biru')
    assert.deepEqual(restarted.queue, [])
  })
}

test('a live Undo remembers it did nothing, then sends the edit that preceded the lost delete', async (t) => {
  const a = await world(t).signIn()
  const v = vehicle(a.garage)
  const e = fill(v)
  await a.mutate(put('vehicle', v), put('entry', e))
  let saved = emptyState()
  let queue: Pending[] = []
  const sends: Mutation[][] = []
  const open = () =>
    new Replica(
      {
        push: async (ops) => {
          sends.push(ops)
          if (sends.length === 1) throw new Error('lost delete')
          const answer = await a.mutate(...ops)
          if (sends.length === 2) throw new Error('lost undo answer')
          return answer
        },
        pull: async (cursor) => (await a.sync(cursor ?? undefined)).body,
        saveState: (s) => {
          saved = structuredClone(s)
        },
        saveQueue: (q) => {
          queue = structuredClone(q)
        },
      },
      saved,
      queue,
    )
  const phone = open()
  await phone.sync()
  const edited = { ...e, amount_sen: 7000 }
  phone.write([
    { table: 'entry', put: edited },
    { table: 'entry', del: { id: e.id, garage_id: a.garage } },
  ])
  await assert.rejects(phone.sync(), /lost delete/)
  await a.mutate(put('entry', { ...e, note: 'corrected' }))
  const next = open()
  next.write([{ table: 'entry', put: edited, undo: true }])
  await assert.rejects(next.sync(), /lost undo answer/)
  await open().sync()
  const expected = { ...edited, note: 'corrected' }
  assert.equal((await a.sync()).body.rows.entry[0].amount_sen, 7000)
  assert.deepEqual(saved.tables.entry[e.id], expected)
  assert.deepEqual(queue, [])
  assert.deepEqual(sends[2], sends[1])
  assert.deepEqual(sends[3]?.[0]?.fields, ['amount_sen'])
})

test('a receipt from the deployment gap with revision zero releases the queue and pulls', async (t) => {
  const w = world(t)
  const a = await w.signIn()
  const v = vehicle(a.garage)
  const first = put('vehicle', v)
  await a.mutate(first)
  w.app.prepare('UPDATE applied SET rev = 0 WHERE op = ?').run(first.op)
  await a.mutate(put('vehicle', { ...v, name: 'Biru' }))
  const phone = new Replica(
    {
      push: (ops) => a.mutate(...ops),
      pull: async (cursor) => (await a.sync(cursor ?? undefined)).body,
      saveState() {},
      saveQueue() {},
    },
    emptyState(),
    [{ ...first, table: 'vehicle', put: v, phase: 'sent' }],
  )
  await phone.sync()
  assert.deepEqual(phone.queue, [])
  assert.equal(phone.state.tables.vehicle[v.id]?.name, 'Biru')
})

test('a failed pull leaves only D1’s merged values in the confirmed snapshot', async (t) => {
  const a = await world(t).signIn()
  const v = vehicle(a.garage)
  const e = fill(v)
  await a.mutate(put('vehicle', v), put('entry', e))
  let saved = emptyState()
  const phone = new Replica(
    {
      push: (ops) => a.mutate(...ops),
      pull: async () => {
        throw new Error('offline')
      },
      saveState: (s) => {
        saved = s
      },
      saveQueue() {},
    },
    emptyState(),
    [],
  )
  phone.apply((await a.sync()).body)
  await a.mutate(put('entry', { ...e, note: 'other phone' }))
  phone.write([{ table: 'entry', put: { ...e, amount_sen: 7000 } }])
  await assert.rejects(phone.sync(), /offline/)
  assert.deepEqual(saved.tables.entry[e.id], { ...e, amount_sen: 7000, note: 'other phone' })
})

test('a later edit queued behind Undo wins over the pre-delete edit', async (t) => {
  const a = await world(t).signIn()
  const v = vehicle(a.garage)
  const e = fill(v)
  await a.mutate(put('vehicle', v), put('entry', e))
  let lose = true
  const phone = new Replica(
    {
      push: async (ops) => {
        if (lose) throw new Error('lost delete')
        return a.mutate(...ops)
      },
      pull: async (cursor) => (await a.sync(cursor ?? undefined)).body,
      saveState() {},
      saveQueue() {},
    },
    emptyState(),
    [],
  )
  await phone.sync()
  const edit = { ...e, amount_sen: 7000, note: 'before' }
  phone.write([
    { table: 'entry', put: edit },
    { table: 'entry', del: { id: e.id, garage_id: a.garage } },
  ])
  await assert.rejects(phone.sync(), /lost delete/)
  phone.write([{ table: 'entry', put: edit, undo: true }])
  const later = { ...edit, amount_sen: 8000 }
  phone.write([{ table: 'entry', put: later }])
  lose = false
  await phone.sync()
  assert.deepEqual(phone.state.tables.entry[e.id], later)
  assert.deepEqual(phone.queue, [])
})
