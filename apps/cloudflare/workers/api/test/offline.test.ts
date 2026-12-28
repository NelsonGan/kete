import assert from 'node:assert/strict'
import { type TestContext, test } from 'node:test'
import { type Document, newId, type Reminder, type SyncResponse, TABLE_NAMES } from '@kete/shared'
import { emptyState, type Pending, Replica } from '../../../../mobile/src/data/replica.ts'
import { del, fill, put, vehicle, world } from './fixture.ts'

// One short history per seed. The longer three-phone test checks many rounds
// together. Here the entire failing history can be replayed and shortened.
function history(seed: number) {
  let state = seed
  function pick<T>(items: readonly T[]): T {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    const value = items[((state ^ (state >>> 16)) >>> 0) % items.length]
    assert(value !== undefined)
    return value
  }
  const scenario =
    (seed - 1) % 16 < 12
      ? (['limit', 'move', 'conflict', 'undo'] as const)[seed % 4]
      : (['lost edit', 'restore', 'guest edit', 'quiet'] as const)[(seed - 1) % 4]
  assert(scenario)
  const guest = pick([true, false, true, false, false])
  const steps: string[] = []
  const add = (...names: string[]) => {
    for (const name of names) {
      steps.push(name)
      if (pick([true, false, false, false, false])) steps.push('restart')
    }
  }
  if (pick([true, false, false])) add('lose next reply')
  if (scenario === 'lost edit') {
    add('edit amount', 'lose request', 'move fill', 'delete car')
  } else if (scenario === 'restore') {
    add('delete fill', 'sync delete', 'undo', 'move fill', 'delete car')
  } else if (scenario === 'guest edit') {
    add('first note', 'remove guest', 'refusal then lost pull', 'second note', 'invite back')
  } else if (scenario === 'quiet') {
    add(
      'add car',
      'log new fill',
      'refusal then lost pull',
      'sync unchanged',
      pick(['free slot', 'get Pro']),
    )
  } else if (scenario === 'move') {
    const moves = ['move fill', 'move reminder', 'make licence']
    if (pick([true, false, false])) add('add replacement')
    // Rotate the first move, then vary which other records move with it.
    const first = moves.splice(Math.floor(seed / 4) % moves.length, 1)
    add(...first)
    while (moves.length && pick([true, false, true])) {
      const name = pick(moves)
      moves.splice(moves.indexOf(name), 1)
      add(name)
    }
    add('delete car')
    if (!steps.includes('add replacement') && pick([true, false])) add('add car')
  } else if (scenario === 'conflict') {
    add(
      'edit amount',
      'owner deletes fill',
      'refusal then lost pull',
      'owner restores fill',
      'other phone corrects amount',
      'edit note',
    )
  } else if (scenario === 'undo') {
    add('delete fill', 'remove guest', 'refusal then lost pull', 'delete fill')
    if (pick([true, false])) add('delete fill')
    add('undo', 'invite back')
  } else {
    add('add car', 'refusal then lost pull', 'edit new car')
    if (pick([true, false])) add('log new fill')
    add(pick(['archive car', 'delete car']))
  }
  // Interleave writes on the other phones, including edits on the very
  // records that the offline driver is transferring to a different car.
  const actions = ['rename car', 'add another fill', 'restart']
  if (steps.includes('move fill') && scenario !== 'restore') actions.push('annotate fill')
  if (steps.includes('move reminder')) actions.push('rename reminder')
  if (steps.includes('make licence')) actions.push('rename paper')
  for (let i = pick([1, 2, 3]); i > 0; i--) {
    const action = pick(actions)
    actions.splice(actions.indexOf(action), 1)
    steps.splice(steps.indexOf(pick(steps)), 0, action)
  }
  return { scenario, guest: guest || scenario === 'undo' || scenario === 'guest edit', steps }
}

async function replay(t: TestContext, seed: number, steps: string[]) {
  const { scenario, guest, steps: all } = history(seed)
  const shrinking = steps.length < all.length
  const did = (name: string) => steps.includes(name)
  if (
    scenario === 'undo' &&
    !(
      did('remove guest') &&
      did('invite back') &&
      did('undo') &&
      did('refusal then lost pull') &&
      steps.filter((s) => s === 'delete fill').length >= 2
    )
  )
    return
  if (
    scenario === 'conflict' &&
    !(
      did('edit amount') &&
      did('edit note') &&
      did('owner deletes fill') &&
      did('owner restores fill') &&
      did('refusal then lost pull')
    )
  )
    return
  if (scenario === 'restore' && !(did('delete fill') && did('sync delete') && did('undo'))) return
  if (
    scenario === 'guest edit' &&
    !(
      did('first note') &&
      did('remove guest') &&
      did('refusal then lost pull') &&
      did('second note') &&
      did('invite back')
    )
  )
    return
  const w = world(t)
  const owner = await w.signIn()
  const member = await w.signIn('faiz@example.test')
  const garage = owner.garage
  const join = () =>
    w.app
      .prepare("INSERT OR IGNORE INTO garage_member VALUES (?, ?, 'member', 1)")
      .run(garage, member.userId)
  join()
  const a = vehicle(garage)
  const b = vehicle(garage)
  const c = vehicle(garage)
  const e = fill(a)
  const extra = fill(c)
  const another = fill(b)
  const destination = did('add replacement') ? c : b
  const paper: Document = {
    id: newId(),
    garage_id: garage,
    vehicle_id: a.id,
    type: 'grant',
    media: [],
    person_id: null,
    entry_id: null,
    title: null,
    until: null,
    note: null,
  }
  const job: Reminder = {
    id: newId(),
    garage_id: garage,
    vehicle_id: a.id,
    item: 'service',
    enabled: true,
    every_km: 5000,
    every_months: null,
    title: null,
    last_km: null,
    last_on: null,
    snoozed_until: null,
  }
  await owner.mutate(
    put('vehicle', a),
    put('vehicle', b),
    put('entry', e),
    put('document', paper),
    put('reminder', job),
  )
  const offline = new Error('lost pull')
  function phone(account = owner) {
    let saved = emptyState()
    let queue: Pending[] = []
    let lost = false
    let fail = false
    let drop = false
    const open = () =>
      new Replica(
        {
          push: async (ops) => {
            if (lost) throw offline
            const answer = await account.mutate(...ops)
            if (drop) {
              drop = false
              throw offline
            }
            return answer
          },
          pull: async (cursor) => {
            if (fail) throw offline
            return (await account.sync(cursor ?? undefined)).body
          },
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
    return {
      r: open(),
      async loseRequest() {
        lost = true
        await assert.rejects(this.r.sync(), offline)
        lost = false
      },
      loseReply() {
        drop = true
      },
      async deliver() {
        if (drop) await assert.rejects(this.r.sync(), offline)
      },
      restart() {
        this.r = open()
      },
      async refuse() {
        fail = true
        await assert.rejects(this.r.sync(), offline)
        fail = false
      },
      async settle() {
        await this.r.sync()
        this.restart()
        const full: SyncResponse = (await account.sync()).body
        for (const table of TABLE_NAMES) {
          const rows = (full.rows[table] ?? []).map(({ rev, updated_at: _, ...row }) => {
            assert.equal(saved.revisions[`${table}:${row.id}`], rev, 'revision')
            return [row.id, row]
          })
          assert.deepEqual(saved.tables[table], Object.fromEntries(rows), 'snapshot')
        }
      },
    }
  }
  const phones = [phone(), phone(), phone(member)] as const
  for (const p of phones) await p.r.sync()
  const driver = guest ? phones[2] : phones[0]
  const remove = { table: 'entry' as const, del: { id: e.id, garage_id: garage } }
  const undo = { table: 'entry' as const, put: e, undo: true }
  const other = phones[1].r
  const third = guest ? phones[0].r : phones[2].r
  for (const step of steps) {
    const r = driver.r
    switch (step) {
      case 'lose request':
        await driver.loseRequest()
        break
      case 'sync delete':
        await driver.deliver()
        await r.sync()
        break
      case 'first note':
      case 'second note':
        r.write([{ table: 'entry', put: { ...e, note: step } }])
        break
      case 'sync unchanged': {
        const refusals = () =>
          w.app.prepare('SELECT COUNT(*) AS n FROM applied WHERE refused IS NOT NULL').get()?.n
        const before = refusals()
        if (shrinking && !before) return
        await r.sync()
        driver.restart()
        await driver.r.sync()
        assert.equal(refusals(), before, 'repeat refusals')
        break
      }
      case 'free slot':
        await owner.mutate(del('vehicle', a.id, garage))
        break
      case 'get Pro':
        w.app
          .prepare('INSERT INTO subscription (user_id, is_pro, checked_at) VALUES (?, 1, ?)')
          .run(owner.userId, Date.now())
        break
      case 'restart':
        driver.restart()
        break
      case 'lose next reply':
        driver.loseReply()
        break
      case 'rename car':
        other.write([{ table: 'vehicle', put: { ...b, name: 'Merah' } }])
        await other.sync()
        break
      case 'add another fill':
        third.write([{ table: 'entry', put: another }])
        await third.sync()
        break
      case 'rename reminder':
        other.write([{ table: 'reminder', put: { ...job, title: 'Service' } }])
        await other.sync()
        break
      case 'rename paper':
        third.write([{ table: 'document', put: { ...paper, title: 'Paper' } }])
        await third.sync()
        break
      case 'annotate fill':
        other.write([{ table: 'entry', put: { ...e, note: 'Highway' } }])
        await other.sync()
        break
      case 'move fill':
        r.write([
          {
            table: 'entry',
            put: { ...(r.state.tables.entry[e.id] ?? e), vehicle_id: destination.id },
          },
        ])
        break
      case 'move reminder':
        r.write([{ table: 'reminder', put: { ...job, vehicle_id: destination.id } }])
        break
      case 'make licence':
        r.write([{ table: 'document', put: { ...paper, vehicle_id: null, type: 'licence' } }])
        break
      case 'delete car':
        r.write([{ table: 'vehicle', del: { id: a.id, garage_id: garage } }])
        break
      case 'archive car':
        r.write([{ table: 'vehicle', put: { ...a, archived_at: 1800000000000 } }])
        break
      case 'log new fill':
        r.write([{ table: 'entry', put: extra }])
        break
      case 'add replacement':
      case 'add car':
        r.write([{ table: 'vehicle', put: c }])
        break
      case 'edit new car':
        r.write([{ table: 'vehicle', put: { ...c, name: 'Biru' } }])
        break
      case 'edit amount':
        r.write([{ table: 'entry', put: { ...e, amount_sen: 7000 + seed } }])
        break
      case 'edit note': {
        const current = r.state.tables.entry[e.id]
        if (!current && shrinking) return
        assert(current)
        r.write([{ table: 'entry', put: { ...current, note: 'later' } }])
        break
      }
      case 'owner deletes fill':
        phones[1].r.write([remove])
        await phones[1].r.sync()
        break
      case 'owner restores fill':
        phones[1].r.write([undo])
        await phones[1].r.sync()
        break
      case 'other phone corrects amount': {
        third.write([{ table: 'entry', put: { ...e, amount_sen: 8000 } }])
        await third.sync()
        break
      }
      case 'delete fill':
        r.write([remove])
        break
      case 'undo':
        r.write([undo])
        break
      case 'remove guest':
        w.app
          .prepare('DELETE FROM garage_member WHERE garage_id = ? AND user_id = ?')
          .run(garage, member.userId)
        break
      case 'invite back':
        if (!steps.includes('remove guest')) return
        join()
        break
      case 'refusal then lost pull':
        await driver.deliver()
        await driver.refuse()
        if (!r.queue.some((q) => q.refused) && shrinking) return
        assert(
          r.queue.some((q) => q.refused),
          'expected a refusal',
        )
        break
      default:
        assert.fail(step)
    }
  }
  await driver.deliver()
  await driver.r.sync()
  for (const p of phones) await p.settle()
  const rows = phones[0].r.state.tables
  if (scenario === 'lost edit' && did('edit amount') && did('move fill'))
    assert.equal(rows.entry[e.id]?.amount_sen, 7000 + seed, 'amount before move')
  if (scenario === 'guest edit') assert.equal(rows.entry[e.id]?.note, 'second note', 'guest note')
  if (
    scenario === 'quiet' &&
    did('log new fill') &&
    did('add car') &&
    (did('free slot') || did('get Pro'))
  )
    assert.deepEqual(rows.entry[extra.id], extra, 'resumed fill')
  if (did('rename car')) assert.equal(rows.vehicle[b.id]?.name, 'Merah', 'car name')
  if (did('add another fill')) assert.deepEqual(rows.entry[another.id], another, 'other fill')
  if (did('rename reminder') && did('move reminder'))
    assert.equal(rows.reminder[job.id]?.title, 'Service', 'reminder title')
  if (did('rename paper') && did('make licence'))
    assert.equal(rows.document[paper.id]?.title, 'Paper', 'paper title')
  if (did('annotate fill') && did('move fill'))
    assert.equal(rows.entry[e.id]?.note, 'Highway', 'fill note')
  if (did('move fill')) assert.equal(rows.entry[e.id]?.vehicle_id, destination.id, 'moved fill')
  if (did('delete car')) assert.equal(rows.vehicle[a.id], undefined, 'old car')
  if (did('log new fill') && did('edit new car') && (did('archive car') || did('delete car')))
    assert.deepEqual(rows.entry[extra.id], extra, 'new fill')
  if (did('move reminder'))
    assert.equal(rows.reminder[job.id]?.vehicle_id, destination.id, 'moved reminder')
  if (did('make licence')) assert.equal(rows.document[paper.id]?.vehicle_id, null, 'licence')
  if (scenario === 'conflict') {
    assert.equal(rows.entry[e.id]?.amount_sen, 7000 + seed, 'refused amount')
    assert.equal(rows.entry[e.id]?.note, 'later', 'new note')
  }
  if (did('undo') && did('invite back')) assert.deepEqual(rows.entry[e.id], e, 'undo every delete')
  if (did('edit new car') && (did('archive car') || did('delete car')))
    assert.equal(rows.vehicle[c.id]?.name, 'Biru', 'new car')
  if (!shrinking) for (const p of phones) assert.deepEqual(p.r.queue, [], 'stuck')
}

// Histories are short enough to try subsequences in increasing length. Keep
// the same assertion, so an invalid replay cannot replace the original bug.
function* subsets(steps: string[], length: number): Generator<string[]> {
  if (!length) yield []
  else
    for (let i = 0; i <= steps.length - length; i++) {
      for (const rest of subsets(steps.slice(i + 1), length - 1))
        yield [steps[i] as string, ...rest]
    }
}
const first = Number(process.env.KETE_FIRST_SEED ?? 1)
const count = Number(process.env.KETE_SEEDS ?? 16)
for (let seed = first; seed < first + count; seed++) {
  test(`offline history ${seed}`, async (t) => {
    const { guest, steps } = history(seed)
    try {
      await replay(t, seed, steps)
    } catch (error) {
      const message = (e: unknown) => (e instanceof Error ? e.message.split('\n')[0] : '')
      let shortest = steps
      search: for (let n = 1; n < steps.length; n++) {
        for (const subset of subsets(steps, n)) {
          try {
            await replay(t, seed, subset)
          } catch (other) {
            if (message(other) === message(error)) {
              shortest = subset
              break search
            }
          }
        }
      }
      t.diagnostic(`seed ${seed} (${guest ? 'guest' : 'owner'}): ${shortest.join(' → ')} → sync`)
      throw error
    }
  })
}

test('a delayed copy of a refused creation cannot take a newly freed slot', async (t) => {
  const a = await world(t).signIn()
  const v = vehicle(a.garage)
  await a.mutate(put('vehicle', v), put('vehicle', vehicle(a.garage)))
  const refused = put('vehicle', vehicle(a.garage))
  assert.equal((await a.mutate(refused))[0].code, 'vehicle_limit')
  await a.mutate(del('vehicle', v.id, a.garage))
  assert.equal((await a.mutate(refused))[0].code, 'vehicle_limit')
  assert.equal((await a.sync()).body.rows.vehicle.length, 1)
})

test('a move at the end of a batch reaches D1 before deleting the old car in the next batch', async (t) => {
  const owner = await world(t).signIn()
  const a = vehicle(owner.garage)
  const b = vehicle(owner.garage)
  const e = fill(a)
  await owner.mutate(put('vehicle', a), put('vehicle', b), put('entry', e))
  const sizes: number[] = []
  const phone = new Replica(
    {
      push: (ops) => {
        sizes.push(ops.length)
        return owner.mutate(...ops)
      },
      pull: async (cursor) => (await owner.sync(cursor ?? undefined)).body,
      saveState() {},
      saveQueue() {},
    },
    emptyState(),
    [],
  )
  await phone.sync()
  phone.write([
    ...Array.from({ length: 49 }, () => ({ table: 'entry' as const, put: fill(b) })),
    { table: 'entry', put: { ...e, vehicle_id: b.id } },
    { table: 'vehicle', del: { id: a.id, garage_id: a.garage_id } },
  ])
  await phone.sync()
  assert.deepEqual(sizes, [50, 1])
  assert.equal(phone.state.tables.entry[e.id]?.vehicle_id, b.id)
  assert.deepEqual(phone.queue, [])
})

test('replacing a car in a full garage keeps a fill moved to its replacement', async (t) => {
  const owner = await world(t).signIn()
  const a = vehicle(owner.garage)
  const b = vehicle(owner.garage)
  const replacement = vehicle(owner.garage)
  const e = fill(a)
  await owner.mutate(put('vehicle', a), put('vehicle', b), put('entry', e))
  const phone = new Replica(
    {
      push: (ops) => owner.mutate(...ops),
      pull: async (cursor) => (await owner.sync(cursor ?? undefined)).body,
      saveState() {},
      saveQueue() {},
    },
    emptyState(),
    [],
  )
  await phone.sync()
  phone.write([
    { table: 'vehicle', put: replacement },
    { table: 'entry', put: { ...e, vehicle_id: replacement.id } },
    { table: 'vehicle', del: { id: a.id, garage_id: a.garage_id } },
  ])
  await phone.sync()
  assert.equal(phone.state.tables.entry[e.id]?.vehicle_id, replacement.id)
  assert.deepEqual(phone.queue, [])
})

test('a refused move keeps the original car on D1 until its destination exists', async (t) => {
  const owner = await world(t).signIn()
  const a = vehicle(owner.garage)
  const b = vehicle(owner.garage)
  const e = fill(a)
  await owner.mutate(put('vehicle', a), put('entry', e))
  const phone = new Replica(
    {
      push: (ops) => owner.mutate(...ops),
      pull: async (cursor) => (await owner.sync(cursor ?? undefined)).body,
      saveState() {},
      saveQueue() {},
    },
    emptyState(),
    [],
  )
  await phone.sync()
  phone.write([
    { table: 'entry', put: { ...e, vehicle_id: b.id } },
    { table: 'vehicle', del: { id: a.id, garage_id: a.garage_id } },
  ])
  await phone.sync()
  assert.equal((await owner.sync()).body.rows.entry[0]?.vehicle_id, a.id)
  await owner.mutate(put('vehicle', b))
  await phone.sync()
  assert.equal(phone.state.tables.entry[e.id]?.vehicle_id, b.id)
  assert.deepEqual(phone.queue, [])
})

test('100 background syncs keep just the original 12 refusals until the driver retries', async (t) => {
  const w = world(t)
  const a = await w.signIn()
  await a.mutate(put('vehicle', vehicle(a.garage)), put('vehicle', vehicle(a.garage)))
  const phone = new Replica(
    {
      push: (ops) => a.mutate(...ops),
      pull: async (cursor) => (await a.sync(cursor ?? undefined)).body,
      saveState() {},
      saveQueue() {},
    },
    emptyState(),
    [],
  )
  await phone.sync()
  const v = vehicle(a.garage)
  phone.write([
    { table: 'vehicle', put: v },
    ...Array.from({ length: 11 }, () => ({ table: 'entry' as const, put: fill(v) })),
  ])
  const count = () =>
    w.app.prepare('SELECT COUNT(*) AS n FROM applied WHERE refused IS NOT NULL').get()?.n
  for (let i = 0; i < 100; i++) await phone.sync()
  assert.equal(count(), 12)
  assert.equal(phone.queue.length, 12)
  phone.retryRefused(a.garage)
  await phone.sync()
  assert.equal(count(), 24)
})
