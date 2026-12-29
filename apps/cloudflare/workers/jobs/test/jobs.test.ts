import assert from 'node:assert/strict'
import { timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { weatherAreas } from '@kete/data'
import { chargers } from '../src/chargers.ts'
import { cleanup } from '../src/cleanup.ts'
import { fuelPrices } from '../src/fuel-prices.ts'
import worker, { schedule } from '../src/index.ts'
import { places, refresh } from '../src/places.ts'
import { brandOf, toPoi } from '../src/poi.ts'
import { forecast, toDay } from '../src/weather.ts'
import { database } from './db.ts'

// Trimmed level observations from data.gov.my's fuelprice catalogue.
const before = {
  date: '2025-09-25',
  series_type: 'level',
  ron95: 2.05,
  ron95_budi95: null,
  ron97: 3.21,
  diesel: 2.93,
  diesel_budi: null,
  diesel_eastmsia: 2.15,
}
const after = { ...before, date: '2025-09-30', ron95: 2.6, ron95_budi95: 1.99 }
const june = { ...after, date: '2026-06-25', ron95: 3.47, ron97: 4.1, diesel: 4.07 }
const july = {
  ...june,
  date: '2026-07-01',
  ron95: 3.37,
  ron97: 4,
  diesel: 3.97,
  diesel_budi: 2.1,
  diesel_eastmsia: 3.97,
}

test('level prices in sen, both subsidy cutovers and repeat imports', async (t) => {
  const env = database()
  const limits: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    limits.push(new URL(url).searchParams.get('limit') ?? '')
    return Response.json([
      { ...july, date: '2026-07-09' },
      july,
      june,
      after,
      before,
      { ...before, series_type: 'change_weekly', ron95: 1 },
    ])
  })
  for (let i = 0; i < 2; i++) await fuelPrices(env)
  assert.deepEqual(limits, ['260', '10'])
  assert.deepEqual(
    env.sql
      .prepare('select * from fuel_price order by date')
      .all()
      .map((r) => Object.values(r)),
    [
      ['2025-09-25', 205, 205, 321, 293, 293, 215],
      ['2025-09-30', 260, 199, 321, 293, 293, 215],
      ['2026-06-25', 347, 199, 410, 407, 407, 215],
      ['2026-07-01', 337, 199, 400, 397, 210, 397],
      ['2026-07-09', 337, 199, 400, 397, 210, 397],
    ],
  )
})

test('zero or a jump cannot replace a stored price or add a bad week', async (t) => {
  const env = database()
  let rows = [after]
  t.mock.method(globalThis, 'fetch', async () => Response.json(rows))
  await fuelPrices(env)
  rows = [
    { ...after, ron95: 8 },
    { ...after, date: '2025-10-02', ron95_budi95: 0 },
    { ...after, date: '2025-10-09', diesel: 6 },
  ]
  assert.deepEqual(await fuelPrices(env), { written: 0, skipped: 3 })
  assert.equal(env.sql.prepare('select ron95 from fuel_price').get()?.ron95, 260)
})

const shell = {
  type: 'way' as const,
  id: 35352641,
  center: { lat: 3.0593163, lon: 101.5090637 },
  tags: { amenity: 'fuel', brand: 'Shell', compressed_air: 'yes' },
}
test('OSM centres, brand spellings, sockets and unknown amenities', () => {
  assert.deepEqual(
    [
      'PETRONAS',
      'Petron (ESSO)',
      'BHPetrol',
      'BH Petrol',
      'FIVE',
      'chargEV',
      'TNB Electron',
      'DC Handal',
      'Jom Charge',
      'Sonic Boom',
      'Shell Recharge',
    ].map((b) => brandOf(b)),
    [
      'petronas',
      'petron',
      'bhp',
      'bhp',
      'five',
      'chargev',
      'tnb',
      'dchandal',
      'jomcharge',
      'sonicboom',
      'shell',
    ],
  )
  assert.deepEqual(toPoi('fuel', shell), {
    kind: 'fuel',
    id: 'w35352641',
    brand: 'shell',
    name: 'Shell',
    ...shell.center,
    street: null,
    city: null,
    tags: { air: true },
  })
  const charger = toPoi('charge', {
    type: 'node',
    id: 8323408889,
    lat: 3.0650098,
    lon: 101.5970579,
    tags: {
      'socket:chademo': '1',
      'socket:chademo:output': '50 kW',
      'socket:type2': '1',
      'socket:type2:output': '43 kW',
      'socket:type2_combo': '1',
      'socket:type2_combo:output': '50 kW',
      operator: 'ABB Malaysia Sunway',
    },
  })
  assert.deepEqual(charger?.tags, {
    operator: 'ABB Malaysia Sunway',
    ac: 43,
    dc: 50,
    sockets: ['type2', 'ccs2', 'chademo'],
  })
  const tags = {
    shop: 'motorcycle_repair',
    opening_hours: '24/7',
    toilets: 'no',
    atm: 'yes',
    prayer_room: 'yes',
    'contact:phone': '123',
  }
  assert.deepEqual(toPoi('workshop', { ...shell, tags })?.tags, {
    moto: true,
    hours: '24/7',
    open24: true,
    atm: true,
    surau: true,
    phone: '123',
  })
})

test('prune at 70% distinct ids, only within a kind and source', async () => {
  const { sql, COMMON } = database()
  const rows = Array.from({ length: 10 }, (_, id) => toPoi('charge', { ...shell, id }))
  const count = () => sql.prepare('select count(*) as n from place').get()?.n
  await refresh(COMMON, 'charge', 'osm', rows, 1)
  await refresh(COMMON, 'charge', 'ocm', [{ ...rows[0], id: 'o1' }], 1)
  await refresh(COMMON, 'fuel', 'osm', [toPoi('fuel', shell)], 1)
  await refresh(COMMON, 'charge', 'osm', [...rows.slice(0, 6), rows[0]], 2)
  assert.equal(count(), 12)
  await refresh(COMMON, 'charge', 'osm', rows.slice(0, 7), 3)
  assert.equal(count(), 9)
})

test('both mirrors can fail for one kind while the others refresh', async (t) => {
  const env = database()
  let failures = 0
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const q = new URL(url).searchParams.get('data') ?? ''
    if (q.includes('amenity=fuel')) {
      failures++
      return Response.json({ remark: 'timeout', elements: [shell] })
    }
    return Response.json({ elements: [{ ...shell, id: q.length }] })
  })
  assert.deepEqual(await places(env), { charge: 1, wash: 1, workshop: 1, tyres: 1, fuel: null })
  assert.equal(failures, 2)
  assert.equal(env.sql.prepare('select count(*) n from place').get()?.n, 4)
})

test('OCM skips restricted providers, private sites and nearby matching operators across cells', async (t) => {
  const { COMMON } = database()
  await refresh(
    COMMON,
    'charge',
    'osm',
    [
      toPoi('charge', {
        ...shell,
        center: { lat: 3.0499, lon: 101.5 },
        tags: { operator: 'ChargeSini' },
      }),
    ],
    1,
  )
  const row = {
    ID: 459522,
    DataProviderID: 41,
    UsageTypeID: 1,
    StatusTypeID: 50,
    AddressInfo: { Title: 'Test', Latitude: 3.0501, Longitude: 101.5, CountryID: 137 },
    Connections: [{ ConnectionTypeID: 1036, PowerKW: 22 }],
  }
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json([
      row,
      { ...row, ID: 2, DataProviderID: 1, OperatorInfo: { Title: 'Gentari' } },
      { ...row, ID: 3, DataProviderID: 26 },
      { ...row, ID: 4, UsageTypeID: 2, DataProviderID: 1 },
    ]),
  )
  const extra = await chargers('test', COMMON)
  assert.deepEqual(
    extra.map((p) => [p.id, p.tags.ac, p.brand]),
    [['o2', 22, 'gentari']],
  )
})

test('cron registration and authenticated manual triggers', async (t) => {
  const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'))
  assert.deepEqual(config.triggers.crons.sort(), Object.keys(schedule).sort())
  assert.equal(schedule['30 9-15 * * WED'], 'fuel-prices')
  const env = database()
  const request = (token: string) =>
    new Request('https://example.org/run/cleanup', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
    })
  assert.equal((await worker.fetch(request('test'), env)).status, 404)
  const secure = { ...env, JOBS_TOKEN: 'test' }
  Object.defineProperty(crypto.subtle, 'timingSafeEqual', {
    configurable: true,
    value: timingSafeEqual,
  })
  t.after(() => Reflect.deleteProperty(crypto.subtle, 'timingSafeEqual'))
  assert.equal((await worker.fetch(request('bad'), secure)).status, 401)
  assert.equal((await worker.fetch(request('test'), secure)).status, 200)
})

test('cleanup respects ISO and numeric expiry, MYT months and tombstones', async () => {
  const env = database()
  const now = Date.parse('2026-12-31T16:00:00Z')
  env.sql.exec(`INSERT INTO user VALUES ('u','a','a',1,null,0,0);
 INSERT INTO garage VALUES ('g','u','a',0,0);
 INSERT INTO session VALUES ('s','2026-12-31T16:00:00.000Z','t',0,0,null,null,'u');
 INSERT INTO verification VALUES ('v','a','a',${now - 1},0,0),('keep','b','a','2027-01-01T00:00:00Z',0,0);
 INSERT INTO rateLimit VALUES ('r','a',1,${now - 86400001}),('keep','b',1,${now - 86400000});
 INSERT INTO sign_in_limit VALUES ('a','code_sent','2026-12-31',1),('a','code_sent','2027-01-01',1);
 INSERT INTO garage_invite VALUES ('g','a','b',${now});
 INSERT INTO usage_counter VALUES ('u','scan','2025-11',1),('u','scan','2025-12',1);
 INSERT INTO tombstone VALUES ('g','entry','a',1);`)
  assert.deepEqual(await cleanup(env, now), { deleted: 6, photos: 0 })
  for (const table of ['verification', 'rateLimit', 'sign_in_limit', 'usage_counter', 'tombstone'])
    assert.equal(env.sql.prepare(`select count(*) n from ${table}`).get()?.n, 1)
})

test('photos nothing refers to go after a month, and no others', async () => {
  const env = database()
  const sunday = Date.parse('2026-12-27T19:45:00Z')
  const old = sunday - 40 * 86_400_000
  env.sql.exec(`INSERT INTO user VALUES ('u','a','a',1,null,0,0);
 INSERT INTO garage VALUES ('g','u','a',0,0);
 INSERT INTO vehicle (id, garage_id, kind, power, plate, body, paint, face, region, start_km, start_at, rev, updated_at)
   VALUES ('v','g','car','petrol','A 1','hatch','#fff','kuning','peninsular',0,0,1,0);
 INSERT INTO entry (id, garage_id, vehicle_id, kind, at, amount_sen, media, rev, updated_at)
   VALUES ('e','g','v','fuel',0,0,'["kept"]',1,0);
 INSERT INTO document (id, garage_id, type, media, rev, updated_at) VALUES ('d','g','grant','["paper"]',1,0);
 INSERT INTO media VALUES ('kept','g','image/jpeg',1,'u',${old}),('paper','g','application/pdf',1,'u',${old}),
   ('gone','g','image/jpeg',1,'u',${old}),('new','g','image/jpeg',1,'u',${sunday});`)
  assert.equal((await cleanup(env, sunday - 86_400_000)).photos, 1)
  assert.equal((await cleanup(env, sunday)).photos, 0)
  assert.deepEqual(env.erased, ['g/g/gone'])
  assert.equal(env.sql.prepare('select count(*) n from media').get()?.n, 3)
})

const met = {
  date: '2026-12-28',
  morning_forecast: 'Tiada Hujan',
  afternoon_forecast: 'Ribut petir di beberapa tempat',
  night_forecast: 'Hujan di beberapa tempat',
  min_temp: 24,
  max_temp: 32,
}

test('MET’s Malay becomes something to act on', () => {
  assert.deepEqual(toDay({ ...met, location: { location_id: 'Ds001' } }), {
    date: '2026-12-28',
    rain: 'storm',
    when: ['afternoon', 'night'],
    min: 24,
    max: 32,
  })
})

test('the forecast is replaced whole, and an outage leaves the last one alone', async (t) => {
  const env = database()
  const rows = (count: number, date: string) =>
    weatherAreas.slice(0, count).map((a) => ({ ...met, date, location: { location_id: a.id } }))
  let answer = rows(weatherAreas.length, '2026-12-28')
  t.mock.method(globalThis, 'fetch', async () => Response.json(answer))
  assert.equal((await forecast(env)).areas, weatherAreas.length)
  answer = rows(weatherAreas.length, '2026-12-29')
  await forecast(env)
  const dates = () =>
    env.sql
      .prepare('SELECT DISTINCT date FROM forecast')
      .all()
      .map((r) => r.date)
  assert.deepEqual(dates(), ['2026-12-29'])
  answer = rows(3, '2026-12-30')
  await assert.rejects(forecast(env), /only 3 areas/)
  assert.deepEqual(dates(), ['2026-12-29'])
})

test('a weekday cleanup drains multiple pages of orphaned files', async () => {
  const env = database()
  env.sql.exec(`INSERT INTO user VALUES ('u','a','a',1,null,0,0);
    INSERT INTO garage VALUES ('g','u','a',0,0);
    WITH RECURSIVE ids(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM ids WHERE n<1250)
    INSERT INTO media SELECT 'paper'||n,'g','application/pdf',1,'u',0 FROM ids;`)
  const monday = Date.parse('2026-12-28T19:45:00Z')
  assert.equal((await cleanup(env, monday)).photos, 1250)
  assert.equal(new Set(env.erased).size, 1250)
  assert.equal(env.sql.prepare('SELECT COUNT(*) n FROM media').get()?.n, 0)
})
