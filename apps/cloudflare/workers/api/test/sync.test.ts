import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newId } from '@kete/shared'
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
  await aina.mutate(put('entry', tank))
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

  await aina.mutate(put('entry', tank))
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
  // The other phone was offline and only renamed it.
  await aina.mutate(put('vehicle', { ...myvi, name: 'Merah' }))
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
  assert.deepEqual(codes(await aina.mutate(put('entry', tank))), ['missing_parent'])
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
