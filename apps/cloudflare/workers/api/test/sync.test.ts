import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newId } from '@kete/shared'
import { emptyState, Replica } from '../../../../mobile/src/data/replica.ts'
import { cleanup } from '../../jobs/src/cleanup.ts'
import { del, fill, put, vehicle, world } from './fixture.ts'

const codes = (results: { ok: boolean; code?: string }[]) =>
  results.map((r) => (r.ok ? 'ok' : r.code))

test('a new account gets one garage with its owner as the first driver', async (t) => {
  const { call, signIn, app } = world(t)
  const aina = await signIn()
  const again = await call('GET', '/v1/sync', { token: aina.token })
  assert.equal(again.body.garages.length, 1)
  assert.equal(again.body.garages[0].role, 'owner')
  assert.equal(again.body.garages[0].pro, false)
  assert.deepEqual(again.body.full, [aina.garage])
  assert.equal(aina.person.name, 'aina')
  assert.equal(aina.person.budi, true)
  assert.equal(aina.person.user_id, aina.userId)
  assert.equal((app.prepare('SELECT COUNT(*) AS n FROM garage').get() as { n: number }).n, 1)
})

test('what is saved comes back the same, and only once', async (t) => {
  const { signIn } = world(t)
  const aina = await signIn()
  const myvi = vehicle(aina.garage, { person_id: aina.person.id })
  const tank = fill(myvi, { person_id: aina.person.id })
  assert.deepEqual(codes(await aina.mutate(put('vehicle', myvi), put('entry', tank))), ['ok', 'ok'])

  const { body } = await aina.sync(aina.cursor)
  const { rev: _a, updated_at: _b, ...savedVehicle } = body.rows.vehicle[0]
  const { rev: _c, updated_at: _d, ...savedEntry } = body.rows.entry[0]
  assert.deepEqual(savedVehicle, myvi)
  assert.deepEqual(savedEntry, tank)
  assert.deepEqual(body.full, [])

  const quiet = await aina.sync(body.cursor)
  assert.deepEqual(quiet.body.rows.entry, [])
  assert.deepEqual(quiet.body.rows.vehicle, [])
})

const subscribe = (app: ReturnType<typeof world>['app'], userId: string) =>
  app
    .prepare('INSERT INTO subscription (user_id, is_pro, checked_at) VALUES (?, 1, ?)')
    .run(userId, Date.now())

test('a look is kept with Pro, and without it can only be taken off', async (t) => {
  const { signIn, app } = world(t)
  const aina = await signIn()
  const custom = { wheel: 'mesh' }
  const saved = async () => (await aina.sync()).body.rows.vehicle[0]
  // The rest of the change is made: a free account can still change the colour.
  const myvi = vehicle(aina.garage)
  assert.deepEqual(codes(await aina.mutate(put('vehicle', { ...myvi, custom }))), ['ok'])
  assert.equal((await saved()).custom, null)
  await aina.mutate(put('vehicle', { ...myvi, custom, paint: '#C8202A' }))
  assert.deepEqual([(await saved()).custom, (await saved()).paint], [null, '#C8202A'])

  // Nor by a word that only looks like undo, or on a new row that does not list it.
  await aina.mutate({ ...put('vehicle', { ...myvi, custom }), undo: 1 as unknown as boolean })
  assert.equal((await saved()).custom, null)
  const second = vehicle(aina.garage, { plate: 'KTE 150' })
  await aina.mutate({ ...put('vehicle', { ...second, custom }), fields: ['name'] })
  const rows = (await aina.sync()).body.rows.vehicle as { id: string; custom: unknown }[]
  assert.equal(rows.find((v) => v.id === second.id)?.custom, null)
  await aina.mutate(del('vehicle', second.id, aina.garage))
  // Nor on one that is put back without ever having been here.
  const third = vehicle(aina.garage, { plate: 'KTE 151' })
  const back = { ...put('vehicle', { ...third, custom }), undo: true, baseRev: 0 }
  assert.deepEqual(codes(await aina.mutate(back)), ['conflict'])
  assert.deepEqual(codes(await aina.mutate({ ...back, op: newId(), cancelDelete: newId() })), [
    'ok',
  ])
  const after = (await aina.sync()).body.rows.vehicle as { id: string; custom: unknown }[]
  assert.equal(after.find((v) => v.id === third.id)?.custom, null)
  await aina.mutate(del('vehicle', third.id, aina.garage))

  subscribe(app, aina.userId)
  await aina.mutate(put('vehicle', { ...myvi, custom }))
  assert.deepEqual((await saved()).custom, custom)

  app.prepare('UPDATE subscription SET is_pro = 0').run()
  await aina.mutate(put('vehicle', { ...myvi, custom: { wheel: 'five' }, name: 'Kecil' }))
  assert.deepEqual([(await saved()).custom, (await saved()).name], [custom, 'Kecil'])
  // Deleted by mistake and put back, it is as it was.
  await aina.mutate(del('vehicle', myvi.id, aina.garage))
  await aina.mutate({ ...put('vehicle', { ...myvi, custom }), undo: true })
  assert.deepEqual((await saved()).custom, custom)
  await aina.mutate(put('vehicle', { ...myvi, custom: null }))
  assert.equal((await saved()).custom, null)
})

test('an app from before the studio never undoes what was changed in it', async (t) => {
  const { signIn, app } = world(t)
  const aina = await signIn()
  subscribe(app, aina.userId)
  const custom = { wheel: 'mesh', rim: '#C8A24A' }
  const myvi = vehicle(aina.garage, { custom })
  await aina.mutate(put('vehicle', myvi))
  const { custom: _, ...older } = myvi
  assert.deepEqual(codes(await aina.mutate(put('vehicle', { ...older, name: 'Kecil' }))), ['ok'])
  const saved = async () => (await aina.sync()).body.rows.vehicle[0]
  assert.deepEqual((await saved()).custom, custom)
  assert.equal((await saved()).name, 'Kecil')
  await aina.mutate(put('vehicle', { ...myvi, custom: null }))
  assert.equal((await saved()).custom, null)
})

test('sending the same change twice is harmless', async (t) => {
  const { signIn, app } = world(t)
  const aina = await signIn()
  const myvi = vehicle(aina.garage)
  const op = put('vehicle', myvi)
  await aina.mutate(op)
  assert.deepEqual(codes(await aina.mutate(op)), ['ok'])
  assert.equal((app.prepare('SELECT COUNT(*) AS n FROM vehicle').get() as { n: number }).n, 1)
})

test('a change sent again does not undo what came after it', async (t) => {
  const { signIn } = world(t)
  const aina = await signIn()
  const myvi = vehicle(aina.garage)
  const tank = fill(myvi, { amount_sen: 5_000 })
  const first = put('entry', tank)
  await aina.mutate(put('vehicle', myvi), first)
  await aina.mutate(put('entry', { ...tank, amount_sen: 6_000 }))
  assert.deepEqual(codes(await aina.mutate(first)), ['ok'])
  assert.equal((await aina.sync()).body.rows.entry[0].amount_sen, 6_000)

  const gone = del('entry', tank.id, aina.garage)
  await aina.mutate(gone)
  await aina.mutate({ ...put('entry', tank), undo: true })
  await aina.mutate(gone)
  assert.equal((await aina.sync()).body.rows.entry.length, 1)
})

test('a deleted driver is taken off everything, and other phones hear of it', async (t) => {
  const { signIn } = world(t)
  const aina = await signIn()
  const faiz = { ...aina.person, id: newId(), user_id: null, name: 'Faiz' }
  const { rev: _r, updated_at: _u, ...driver } = faiz as typeof faiz & { rev?: 1; updated_at?: 1 }
  const myvi = vehicle(aina.garage, { person_id: faiz.id })
  const tank = fill(myvi, { person_id: faiz.id })
  assert.deepEqual(
    codes(await aina.mutate(put('person', driver), put('vehicle', myvi), put('entry', tank))),
    ['ok', 'ok', 'ok'],
  )
  const behind = (await aina.sync()).body.cursor
  await aina.mutate(del('person', faiz.id, aina.garage))
  const { body } = await aina.sync(behind)
  assert.deepEqual(body.gone, [{ table: 'person', id: faiz.id, garage_id: aina.garage }])
  assert.equal(body.rows.vehicle[0].person_id, null)
  assert.equal(body.rows.entry[0].person_id, null)
})

test('two vehicles sent at once cannot both take the last free place', async (t) => {
  const { signIn } = world(t)
  const aina = await signIn()
  await aina.mutate(put('vehicle', vehicle(aina.garage)))
  const [a, b] = await Promise.all([
    aina.mutate(put('vehicle', vehicle(aina.garage))),
    aina.mutate(put('vehicle', vehicle(aina.garage))),
  ])
  assert.deepEqual(codes([...a, ...b]).sort(), ['ok', 'vehicle_limit'])
})

test('a refused change never holds back the ones behind it', async (t) => {
  const { signIn } = world(t)
  const aina = await signIn()
  const myvi = vehicle(aina.garage)
  const results = await aina.mutate(
    put('vehicle', myvi),
    put('entry', { ...fill(myvi), amount_sen: 'sixty' }),
    put('entry', fill({ ...myvi, id: newId() })),
    put('nonsense', {}),
    put('entry', fill(myvi)),
  )
  assert.deepEqual(codes(results), ['ok', 'invalid', 'missing_parent', 'invalid', 'ok'])
  assert.equal(results[1].field, 'amount_sen')
})

test('nobody can read or write a garage they are not in', async (t) => {
  const { signIn } = world(t)
  const aina = await signIn()
  const faiz = await signIn('faiz@example.test')
  const myvi = vehicle(aina.garage)
  const tank = fill(myvi)
  await aina.mutate(put('vehicle', myvi), put('entry', tank))

  assert.deepEqual(
    codes(
      await faiz.mutate(
        put('entry', { ...tank, amount_sen: 1 }),
        del('vehicle', myvi.id, aina.garage),
        // His own garage, but her row's id: it must not move or change.
        put('vehicle', { ...myvi, garage_id: faiz.garage, plate: 'STOLEN 1' }),
        // His own row pointing into her garage.
        put('entry', { ...fill(myvi), garage_id: faiz.garage }),
      ),
    ),
    ['not_member', 'not_member', 'missing_parent', 'missing_parent'],
  )
  const { body } = await aina.sync()
  assert.equal(body.rows.vehicle[0].plate, 'VJY 4827')
  assert.equal(body.rows.entry[0].amount_sen, 6_000)
  assert.equal((await faiz.sync()).body.rows.vehicle.length, 0)
})

test('deleting is real, other phones hear of it, and undo brings it back', async (t) => {
  const { signIn, app } = world(t)
  const aina = await signIn()
  const myvi = vehicle(aina.garage)
  const tank = fill(myvi)
  await aina.mutate(put('vehicle', myvi), put('entry', tank))
  const before = (await aina.sync()).body.cursor

  await aina.mutate(del('entry', tank.id, aina.garage))
  assert.equal((app.prepare('SELECT COUNT(*) AS n FROM entry').get() as { n: number }).n, 0)
  const after = await aina.sync(before)
  assert.deepEqual(after.body.gone, [{ table: 'entry', id: tank.id, garage_id: aina.garage }])

  await aina.mutate({ ...put('entry', tank), undo: true })
  const undone = await aina.sync(after.body.cursor)
  assert.equal(undone.body.rows.entry.length, 1)
  assert.deepEqual(undone.body.gone, [])
})

test('a deleted vehicle takes its history with it', async (t) => {
  const { signIn, app } = world(t)
  const aina = await signIn()
  const myvi = vehicle(aina.garage)
  await aina.mutate(put('vehicle', myvi), put('entry', fill(myvi)), put('entry', fill(myvi)))
  await aina.mutate(del('vehicle', myvi.id, aina.garage))
  assert.equal((app.prepare('SELECT COUNT(*) AS n FROM entry').get() as { n: number }).n, 0)
})

test('a phone that puts a deleted vehicle back hears that its history went', async (t) => {
  const { signIn } = world(t)
  const aina = await signIn()
  const myvi = vehicle(aina.garage)
  const tank = fill(myvi)
  await aina.mutate(put('vehicle', myvi), put('entry', tank))
  const behind = (await aina.sync()).body.cursor
  await aina.mutate(del('vehicle', myvi.id, aina.garage))
  await aina.mutate({ ...put('vehicle', { ...myvi, name: 'Merah' }), undo: true })
  const { body } = await aina.sync(behind)
  assert.equal(body.rows.vehicle[0].name, 'Merah')
  assert.deepEqual(body.gone, [{ table: 'entry', id: tank.id, garage_id: aina.garage }])
})

test('a refused change does not take back that the row was deleted', async (t) => {
  const { signIn } = world(t)
  const aina = await signIn()
  const myvi = vehicle(aina.garage)
  const tank = fill(myvi)
  await aina.mutate(put('vehicle', myvi), put('entry', tank))
  const behind = (await aina.sync()).body.cursor
  await aina.mutate(del('vehicle', myvi.id, aina.garage))
  assert.deepEqual(codes(await aina.mutate({ ...put('entry', tank), undo: true })), [
    'missing_parent',
  ])
  const { body } = await aina.sync(behind)
  assert.equal(body.gone.length, 2)
})

test('free is two vehicles; selling one, or swapping one offline, makes room', async (t) => {
  const { signIn } = world(t)
  const aina = await signIn()
  const [one, two, three] = [
    vehicle(aina.garage),
    vehicle(aina.garage),
    vehicle(aina.garage),
  ] as const
  assert.deepEqual(
    codes(await aina.mutate(put('vehicle', one), put('vehicle', two), put('vehicle', three))),
    ['ok', 'ok', 'vehicle_limit'],
  )
  // Changing one already there is always allowed.
  assert.deepEqual(codes(await aina.mutate(put('vehicle', { ...two, name: 'Kereta mak' }))), ['ok'])
  assert.deepEqual(
    codes(
      await aina.mutate(put('vehicle', { ...one, archived_at: Date.now() }), put('vehicle', three)),
    ),
    ['ok', 'ok'],
  )
  assert.deepEqual(codes(await aina.mutate(put('vehicle', one))), ['vehicle_limit'])
  const four = vehicle(aina.garage)
  assert.deepEqual(
    codes(await aina.mutate(del('vehicle', two.id, aina.garage), put('vehicle', four))),
    ['ok', 'ok'],
  )
})

test('Pro lifts the limit, and losing it takes nothing away', async (t) => {
  const { signIn, app } = world(t)
  const aina = await signIn()
  app
    .prepare(
      'INSERT INTO subscription (user_id, is_pro, expires_at, checked_at) VALUES (?, 1, ?, ?)',
    )
    .run(aina.userId, Date.now() + 1e9, Date.now())
  const cars = [1, 2, 3].map(() => vehicle(aina.garage))
  assert.deepEqual(codes(await aina.mutate(...cars.map((c) => put('vehicle', c)))), [
    'ok',
    'ok',
    'ok',
  ])
  app.prepare('UPDATE subscription SET is_pro = 0').run()
  const last = cars[2] as (typeof cars)[number]
  assert.deepEqual(
    codes(await aina.mutate(put('entry', fill(last)), put('vehicle', { ...last, name: 'X' }))),
    ['ok', 'ok'],
  )
  assert.deepEqual(codes(await aina.mutate(put('vehicle', vehicle(aina.garage)))), [
    'vehicle_limit',
  ])
})

test('a phone cannot say which account a driver is', async (t) => {
  const { signIn } = world(t)
  const aina = await signIn()
  const faiz = await signIn('faiz@example.test')
  await aina.mutate(
    put('person', { ...aina.person, name: 'Aina', user_id: null }),
    put('person', { ...aina.person, id: newId(), name: 'Abah', user_id: faiz.userId, sort: 1 }),
  )
  const { body } = await aina.sync()
  const byName = Object.fromEntries(
    body.rows.person.map((p: { name: string; user_id: string }) => [p.name, p.user_id]),
  )
  assert.deepEqual(byName, { Aina: aina.userId, Abah: null })
})

test('a cursor that makes no sense gets everything', async (t) => {
  const { signIn } = world(t)
  const aina = await signIn()
  await aina.mutate(put('vehicle', vehicle(aina.garage)))
  for (const cursor of ['rubbish', btoa('[]'), btoa('{"x":"y"}')]) {
    const { status, body } = await aina.sync(cursor)
    assert.equal(status, 200)
    assert.equal(body.rows.vehicle.length, 1)
    assert.deepEqual(body.full, [aina.garage])
  }
})

test('two phones editing one revision keep unrelated fields and the last correction wins', async (t) => {
  const a = await world(t).signIn()
  const v = vehicle(a.garage)
  const e = fill(v)
  await a.mutate(put('vehicle', v), put('entry', e))
  const baseRev = (await a.sync()).body.rows.entry[0].rev
  const edit = (changes: Partial<typeof e>) => ({
    ...put('entry', { ...e, ...changes }),
    baseRev,
    fields: Object.keys(changes),
  })
  await a.mutate(edit({ note: 'work', amount_sen: 5000 }))
  await a.mutate(edit({ amount_sen: 5500 }))
  const saved = (await a.sync()).body.rows.entry[0]
  assert.equal(saved.note, 'work')
  assert.equal(saved.amount_sen, 5500)
  await a.mutate(del('entry', e.id, a.garage))
  await a.mutate(edit({ amount_sen: 6000 }))
  assert.deepEqual((await a.sync()).body.rows.entry, [])
  await a.mutate({ ...put('entry', e), undo: true, baseRev })
  assert.equal((await a.sync()).body.rows.entry.length, 1)
})

test('a deleted optional driver is cleared when the offline fill arrives', async (t) => {
  const a = await world(t).signIn()
  const driver = { ...a.person, id: newId(), user_id: null }
  const v = vehicle(a.garage)
  await a.mutate(put('person', driver), put('vehicle', v))
  await a.mutate(del('person', driver.id, a.garage))
  const e = fill(v, { person_id: driver.id })
  assert.deepEqual(codes(await a.mutate(put('entry', e))), ['ok'])
  assert.equal((await a.sync()).body.rows.entry[0].person_id, null)
})

test('omitting an optional column keeps it, null clears it', async (t) => {
  const a = await world(t).signIn()
  const v = vehicle(a.garage, { claim_sen: 55 })
  await a.mutate(put('vehicle', v))
  const { claim_sen: _, ...old } = v
  await a.mutate(put('vehicle', { ...old, name: 'Biru' }))
  assert.equal((await a.sync()).body.rows.vehicle[0].claim_sen, 55)
  await a.mutate(put('vehicle', { ...old, claim_sen: null }))
  assert.equal((await a.sync()).body.rows.vehicle[0].claim_sen, null)
})

test('a lost answer retried after 91 days cannot overwrite a correction or undo', async (t) => {
  const { env, signIn } = world(t)
  const a = await signIn()
  const v = vehicle(a.garage)
  await a.mutate(put('vehicle', v))
  const baseRev = (await a.sync()).body.rows.vehicle[0].rev
  const first = { ...put('vehicle', { ...v, name: 'A' }), baseRev, fields: ['name'] }
  await a.mutate(first)
  await a.mutate({ ...first, op: newId(), put: { ...v, name: 'B' } })
  const e = fill(v)
  await a.mutate(put('entry', e))
  const remove = {
    ...del('entry', e.id, a.garage),
    baseRev: (await a.sync()).body.rows.entry[0].rev,
  }
  await a.mutate(remove)
  await a.mutate({ ...put('entry', e), undo: true })
  await cleanup(env, Date.now() + 91 * 86400000)
  await a.mutate(first, remove)
  const { body } = await a.sync()
  assert.equal(body.rows.vehicle[0].name, 'B')
  assert.equal(body.rows.entry.length, 1)
})

test('a phone can make room for a refused car and sync its whole history', async (t) => {
  const a = await world(t).signIn()
  const v = vehicle(a.garage)
  await a.mutate(put('vehicle', v))
  const phone = () =>
    new Replica(
      {
        push: (ops) => a.mutate(...ops),
        pull: async (cursor) => (await a.sync(cursor ?? undefined)).body,
        saveState() {},
        saveQueue() {},
      },
      emptyState(),
      [],
    )
  const left = phone(),
    right = phone()
  await Promise.all([left.sync(), right.sync()])
  const winner = vehicle(a.garage),
    late = vehicle(a.garage)
  const e = fill(late)
  left.write([{ table: 'vehicle', put: winner }])
  right.write([
    { table: 'vehicle', put: late },
    { table: 'entry', put: e },
  ])
  await left.sync()
  await right.sync()
  assert.deepEqual(
    right.queue.map((q) => q.refused),
    ['vehicle_limit', 'missing_parent'],
  )
  assert.deepEqual(right.state.tables.entry[e.id], e)
  right.write([{ table: 'vehicle', put: { ...v, archived_at: Date.now() } }])
  await right.sync()
  assert.deepEqual(right.queue, [])
  await left.sync()
  assert.deepEqual(left.state.tables.entry[e.id], e)

  left.write([{ table: 'entry', put: { ...e, note: 'left' } }])
  right.write([{ table: 'entry', put: { ...e, amount_sen: 6500 } }])
  await left.sync()
  await right.sync()
  assert.equal(right.state.tables.entry[e.id]?.note, 'left')
  assert.equal(right.state.tables.entry[e.id]?.amount_sen, 6500)
  left.write([{ table: 'entry', del: { id: e.id, garage_id: a.garage } }])
  await left.sync()
  right.write([{ table: 'entry', put: { ...e, amount_sen: 8000 } }])
  await right.sync()
  assert(!right.state.tables.entry[e.id])
  assert.equal(right.queue[0]?.refused, 'conflict')
  left.write([{ table: 'entry', put: e, undo: true }])
  await left.sync()
  assert(left.state.tables.entry[e.id])
})

test('clearing a driver link cannot count as accepting a refused edit in the same batch', async (t) => {
  const a = await world(t).signIn()
  const driver = { ...a.person, id: newId(), user_id: null }
  const v = vehicle(a.garage)
  const e = fill(v, { person_id: driver.id })
  await a.mutate(put('person', driver), put('vehicle', v), put('entry', e))
  const edit = put('entry', { ...e, vehicle_id: newId() })
  assert.deepEqual(codes(await a.mutate(del('person', driver.id, a.garage), edit)), [
    'ok',
    'missing_parent',
  ])
  assert.deepEqual(codes(await a.mutate(edit)), ['missing_parent'])
})

test('a paper for a deleted vehicle cannot become a garage-wide paper', async (t) => {
  const a = await world(t).signIn()
  const v = vehicle(a.garage)
  await a.mutate(put('vehicle', v))
  await a.mutate(del('vehicle', v.id, a.garage))
  const paper = { id: newId(), garage_id: a.garage, vehicle_id: v.id, type: 'grant', media: [] }
  assert.deepEqual(codes(await a.mutate(put('document', paper))), ['missing_parent'])
  assert.deepEqual((await a.sync()).body.rows.document, [])
})

test('undo can restore a tombstone but leaves a live row alone', async (t) => {
  const a = await world(t).signIn()
  const v = vehicle(a.garage)
  await a.mutate(put('vehicle', v))
  const e = fill(v)
  await a.mutate(put('entry', e))
  const baseRev = (await a.sync()).body.rows.entry[0].rev
  await a.mutate(del('entry', e.id, a.garage))
  await a.mutate({ ...put('entry', e), undo: true, baseRev })
  await a.mutate(put('entry', { ...e, note: 'corrected' }))
  const before = (await a.sync()).body.rows.entry[0]
  const undo = { ...put('entry', e), undo: true, fields: Object.keys(e), baseRev }
  const [result] = await a.mutate(undo)
  assert.equal(result.ok, true)
  assert.equal(result.rev, before.rev)
  assert.deepEqual((await a.sync()).body.rows.entry[0], before)
  await a.mutate(del('entry', e.id, a.garage))
  await a.mutate(undo)
  assert.deepEqual((await a.sync()).body.rows.entry, [])
})

test('a full garage still distinguishes a missing driver, a conflict and a genuine limit', async (t) => {
  const a = await world(t).signIn()
  const v = vehicle(a.garage)
  await a.mutate(put('vehicle', v), put('vehicle', vehicle(a.garage)))
  const result = await a.mutate(
    put('vehicle', vehicle(a.garage, { person_id: newId() })),
    { ...put('vehicle', v), baseRev: 999, fields: ['name'] },
    put('vehicle', vehicle(a.garage)),
  )
  assert.deepEqual(codes(result), ['missing_parent', 'conflict', 'vehicle_limit'])
})
