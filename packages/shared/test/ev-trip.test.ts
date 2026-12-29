import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  averageKmPerKwh,
  batteryLevel,
  cellCentre,
  cellOf,
  chargedTo,
  chargeMinutes,
  chargeShares,
  findRoute,
  type Highways,
  legsOf,
  POI_KINDS,
  POWERS,
  type Poi,
  planEv,
  planHomeCharge,
  poiKindsFor,
  rankNearby,
  sideOf,
  splitEvenly,
} from '../src/index.ts'
import { at, entry } from './helpers.ts'

test('places and weather use the centre of the same map cell', () => {
  assert.deepEqual(cellCentre(cellOf(3.14, 101.68)), { lat: 3.125, lon: 101.675 })
  assert.deepEqual(cellCentre('-1:-2'), { lat: -0.025, lon: -0.075 })
  for (const cell of ['', '1:2:3', '1.5:2', '12345:2', '0:123456'])
    assert.equal(cellCentre(cell), null)
})

const charge = (
  date: string,
  km: number | null,
  from: number | null,
  to: number | null,
  kwh: number,
  place: 'home' | 'ac' | 'dc',
  sen: number,
) =>
  entry(
    'charge',
    at(date),
    { energy_wh: kwh * 1000, place, price_sen: null, soc_from: from, soc_to: to, minutes: null },
    { odo_km: km, odo_source: km === null ? null : 'typed', amount_sen: sen },
  )

const BATTERY = 40_160

test('energy used is the drop between two charges', () => {
  const legs = legsOf(
    [
      charge('2026-12-20', 14_689, 40, 80, 17, 'home', 711),
      charge('2026-12-26', 14_860, 22, 80, 23.3, 'dc', 3_728),
    ],
    BATTERY,
  )
  assert.equal(legs.length, 1)
  assert.equal(legs[0]?.measured, true)
  assert.ok(Math.abs((legs[0]?.usedWh ?? 0) - 0.58 * BATTERY) < 1)
  assert.ok(Math.abs((averageKmPerKwh(legs) ?? 0) - 7.34) < 0.02)
})

test('a charge logged without the odometer still counts as energy', () => {
  const legs = legsOf(
    [
      charge('2026-12-10', 10_000, 40, 80, 24, 'home', 1_000),
      charge('2026-12-14', null, 30, 80, 30, 'home', 1_290),
      charge('2026-12-18', 10_550, 30, 80, 30, 'home', 1_290),
    ],
    60_480,
  )
  assert.equal(legs.length, 1)
  assert.equal(Math.round(legs[0]?.usedWh ?? 0), 30_240 + 30_000)
  assert.ok((legs[0]?.kmPerKwh ?? 0) < 9.2)
})

test('the battery runs down with distance and never says zero', () => {
  const entries = [charge('2026-12-26', 14_860, 22, 80, 23.3, 'dc', 3_728)]
  const km = (e: { odo_km: number | null }) => e.odo_km ?? 0
  const level = batteryLevel(entries, BATTERY, 7.4, 14_913, km)
  assert.equal(level?.percent, 62)
  assert.equal(level?.rangeKm, 184)
  assert.equal(batteryLevel(entries, BATTERY, 7.4, 20_000, km)?.percent, 10)
})

test('home charging is cheaper per kilometre', () => {
  const shares = chargeShares(
    [
      charge('2026-12-20', null, null, null, 100, 'home', 4_180),
      charge('2026-12-26', null, null, null, 23.3, 'dc', 3_728),
    ],
    7.4,
  )
  assert.deepEqual(
    shares.map((s) => [s.place, Math.round((s.senPerKm ?? 0) * 10) / 10]),
    [
      ['home', 5.6],
      ['dc', 21.6],
    ],
  )
})

test('charging past 80% crawls', () => {
  const first = chargeMinutes(22, 80, BATTERY, 71, true)
  const last = chargeMinutes(80, 100, BATTERY, 71, true)
  assert.ok(first >= 20 && first <= 30, String(first))
  assert.ok(last > first * 0.8, String(last))
})

test('a home charge waits for the cheap hours', () => {
  const tariff = { peakSen: 58, offPeakSen: 41.8, peakFrom: 14, peakTo: 22, flatSen: 50 }
  const plan = planHomeCharge({
    now: at('2026-12-28', 19, 0),
    fromPercent: 62,
    toPercent: 90,
    batteryWh: BATTERY,
    chargerKw: 7,
    tariff,
    timeOfUse: true,
  })
  assert.equal(plan.startAt, at('2026-12-28', 22, 0))
  assert.ok(Math.abs(plan.costSen - plan.energyWh * 0.0418) < 2)
  const weekend = planHomeCharge({
    now: at('2026-12-27', 15, 0),
    fromPercent: 62,
    toPercent: 90,
    batteryWh: BATTERY,
    chargerKw: 7,
    tariff,
    timeOfUse: true,
  })
  assert.equal(weekend.startAt, at('2026-12-27', 15, 0))
})

const map: Highways = {
  places: [
    { id: 'kl', name: 'Kuala Lumpur', state: 'KL', lat: 3.15, lon: 101.68 },
    { id: 'ipoh', name: 'Ipoh', state: 'Perak', lat: 4.6, lon: 101.08 },
    { id: 'penang', name: 'Penang', state: 'Penang', lat: 5.41, lon: 100.33 },
  ],
  nodes: [
    { id: 'duta', name: 'Jalan Duta', lat: 3.18, lon: 101.66 },
    { id: 'ipoh-s', name: 'Ipoh Selatan', lat: 4.55, lon: 101.1 },
    { id: 'juru', name: 'Juru', lat: 5.33, lon: 100.45 },
  ],
  edges: [
    { from: 'kl', to: 'duta', highway: '', highwayName: '', km: 6, tollSen: 0 },
    { from: 'duta', to: 'ipoh-s', highway: 'E1', highwayName: 'PLUS', km: 190, tollSen: 2_000 },
    { from: 'ipoh-s', to: 'juru', highway: 'E1', highwayName: 'PLUS', km: 134, tollSen: 1_550 },
    { from: 'ipoh-s', to: 'ipoh', highway: '', highwayName: '', km: 5, tollSen: 0 },
    {
      from: 'juru',
      to: 'penang',
      highway: '',
      highwayName: '',
      km: 20,
      tollSen: 0,
    },
    { from: 'kl', to: 'penang', highway: '', highwayName: '', km: 370, tollSen: 0 },
  ],
  stops: [
    {
      id: 'tapah-n',
      name: 'R&R Tapah',
      highway: 'E1',
      direction: 'north',
      km: 332.3,
      lat: 4.2,
      lon: 101.27,
      type: 'rnr',
      ev: false,
    },
    {
      id: 'tapah-s',
      name: 'R&R Tapah',
      highway: 'E1',
      direction: 'south',
      km: 332.4,
      lat: 4.2,
      lon: 101.27,
      type: 'rnr',
      ev: false,
    },
    {
      id: 'perak-n',
      name: 'R&R Sungai Perak',
      highway: 'E1',
      direction: 'north',
      km: 249.3,
      lat: 4.83,
      lon: 100.94,
      type: 'rnr',
      ev: true,
    },
  ],
}

test('KL to Penang takes the expressway and passes only northbound stops', () => {
  const route = findRoute(map, 'kl', 'penang')
  assert.equal(route?.km, 350)
  assert.equal(route?.tollSen, 3_550)
  assert.deepEqual(route?.highways, ['E1'])
  assert.deepEqual(
    route?.stops.map((s) => s.stop.id),
    ['tapah-n', 'perak-n'],
  )
  const back = findRoute(map, 'penang', 'kl')
  assert.deepEqual(
    back?.stops.map((s) => s.stop.id),
    ['tapah-s'],
  )
  assert.equal(findRoute(map, 'kl', 'kl'), null)
  assert.equal(findRoute(map, 'kl', 'nowhere'), null)
})

test('an EV stops once, at a stop with a charger, and arrives with something left', () => {
  const route = findRoute(map, 'kl', 'penang')
  assert.ok(route)
  const plan = planEv({
    route,
    startPercent: 100,
    batteryWh: BATTERY,
    kmPerKwh: 7,
    homeSen: 50,
    dcSen: 150,
  })
  assert.equal(plan.charges.length, 1)
  assert.equal(plan.charges[0]?.stop.stop.id, 'perak-n')
  assert.equal(plan.reaches, true)
  assert.ok((plan.levels.at(-1)?.percent ?? 0) > 15)
})

test('shares add back up to the bill', () => {
  assert.deepEqual(splitEvenly(15_246, 4), [3_812, 3_812, 3_811, 3_811])
  assert.equal(
    splitEvenly(100, 3).reduce((a, b) => a + b, 0),
    100,
  )
})

test('a station on the left ahead is on your side, and on the right it is across', () => {
  const me = { lat: 3.13, lon: 101.67 }
  const metresNorth = (m: number) => m / 111_320
  const metresEast = (m: number) => m / (111_320 * Math.cos((3.13 * Math.PI) / 180))
  // Driving north: left is west.
  const left = { lat: me.lat + metresNorth(280), lon: me.lon - metresEast(25) }
  const right = { lat: me.lat + metresNorth(550), lon: me.lon + metresEast(30) }
  const behind = { lat: me.lat - metresNorth(300), lon: me.lon - metresEast(20) }
  const elsewhere = { lat: me.lat + metresNorth(300), lon: me.lon + metresEast(700) }
  assert.equal(sideOf(me, 0, left), 'ahead')
  assert.equal(sideOf(me, 0, right), 'across')
  assert.equal(sideOf(me, 0, behind), 'behind')
  assert.equal(sideOf(me, 0, elsewhere), null)
  // Turn round and the sides swap.
  assert.equal(sideOf(me, 180, right), 'behind')
})

test('the map opens on what the vehicle runs on, and still offers everything', () => {
  const first = (power: Parameters<typeof poiKindsFor>[0]) => poiKindsFor(power)[0]
  assert.equal(first('ev'), 'charge')
  for (const power of ['petrol', 'diesel', 'hybrid', 'phev', null] as const)
    assert.equal(first(power), 'fuel')
  assert.equal(poiKindsFor('phev')[1], 'charge')
  for (const power of POWERS)
    assert.deepEqual([...poiKindsFor(power)].sort(), [...POI_KINDS].sort())
})

test('a nearer station that needs a U-turn drops below one on your side', () => {
  const me = { lat: 3.13, lon: 101.67 }
  const poi = (id: string, north: number, east: number): Poi => ({
    id,
    kind: 'fuel',
    brand: null,
    name: id,
    lat: me.lat + north / 111_320,
    lon: me.lon + east / 111_160,
    street: null,
    city: null,
    tags: {},
  })
  const ranked = rankNearby([poi('across', 300, 30), poi('mine', 700, -30)], me, 0)
  assert.deepEqual(
    ranked.map((r) => r.id),
    ['mine', 'across'],
  )
  const parked = rankNearby([poi('across', 300, 30), poi('mine', 700, -30)], me, null)
  assert.deepEqual(
    parked.map((r) => r.id),
    ['across', 'mine'],
  )
})

test('a missing battery uses the same estimated 50 kWh in every stop and the total', () => {
  const route = findRoute(map, 'kl', 'penang')
  assert.ok(route)
  const stop = route.stops.find((s) => s.stop.ev)
  assert.ok(stop)
  const plan = planEv({
    route: { ...route, km: 350, stops: [{ ...stop, atKm: 200 }] },
    startPercent: 100,
    batteryWh: null,
    kmPerKwh: 5,
    dcSen: 150,
    homeSen: 50,
  })
  assert.equal(plan.estimatedBatteryWh, 50000)
  assert.equal(plan.charges.length, 1)
  const charge = plan.charges[0]
  assert.ok(charge)
  assert.deepEqual(
    [charge.fromPercent, charge.toPercent, charge.energyWh, charge.costSen, charge.minutes],
    [20, 80, 30000, 4500, chargeMinutes(20, 80, 50000, 60, true)],
  )
  assert.equal(plan.energySen, 6500)
})

test('a partial percentage takes only its share of time at the charger', () => {
  assert.equal(chargeMinutes(79.75, 80, 50000, 7.4, false), 1)
})

test('the home plan separates stored energy from energy drawn at the wall', () => {
  const plan = planHomeCharge({
    now: at('2026-12-28'),
    fromPercent: 20,
    toPercent: 80,
    batteryWh: 50000,
    chargerKw: 7.4,
    tariff: { flatSen: 50, peakSen: 58, offPeakSen: 41.8, peakFrom: 14, peakTo: 22 },
    timeOfUse: false,
  })
  assert.deepEqual([plan.storedWh, plan.energyWh, plan.costSen], [30000, 33000, 1650])
})

test('the timer and the estimate follow the same curve across the fast charging threshold', () => {
  for (const kw of [22, 25, 60]) {
    const session = { vehicleId: 'car', startedAt: 0, from: 45, target: 90, kw, priceSen: 150 }
    const minutes = chargeMinutes(45, 90, 50000, kw)
    const progress = chargedTo(session, 50000, 600000)
    assert.equal(progress.fast, kw >= 25)
    assert.equal(progress.minutesLeft, minutes - 10)
    assert.equal(chargedTo(session, 50000, (minutes + 1) * 60000).minutesLeft, 0)
    assert.ok(chargedTo(session, 50000, (minutes - 1) * 60000).percent < 90)
  }
})
