import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { formatRm, regionOfPlate, searchModels } from '@kete/shared'
import { type Packed, pack, unpack } from '../src/list.ts'
import { KM, monthOfDriving, needleAt, type Ride, suppliesFor } from '../src/model.ts'
import { builtRates, DRAWING, everyModel, jobs, makes, rides, WATCHED } from '../src/rides.ts'

const ride = (look: string): Ride => {
  const found = everyModel().find(({ ride }) => ride.look === look)
  assert.ok(found, look)
  return found.ride
}
const month = (r: Ride, km: number, supply = suppliesFor(r)[0], plate = r.plate) =>
  monthOfDriving(r, { km, supply: supply ?? 'budi', plate }, builtRates, jobs)

test('a Myvi at the pump, to the sen', () => {
  const myvi = ride('perodua-myvi-3f')
  // The maker says 21.1 km/L, and four fifths of that is what the app expects.
  assert.ok(Math.abs(myvi.goes - 16.88) < 1e-9)
  const m = month(myvi, 1500)
  assert.equal(m.units, 88_863)
  assert.equal(m.energySen, Math.round((88_863 / 1000) * 199))
  assert.equal(m.past, null)
  assert.equal(m.taxYearSen, 9000)
  assert.equal(m.totalSen, m.energySen + m.careSen + (m.taxSen ?? 0))
  assert.equal(formatRm(month(myvi, 1500, 'market').energySen), 'RM299.47')
})

test('litres past the quota are charged at market price', () => {
  const hilux = ride('toyota-hilux-7')
  const m = monthOfDriving(
    hilux,
    { km: 3000, supply: 'budi', plate: hilux.plate },
    { ...builtRates, quotaLitres: 100 },
    jobs,
  )
  assert.equal(m.units, 240_000)
  assert.deepEqual(m.past, { ml: 140_000, sen: 140 * 422, rate: 422 })
  assert.equal(m.energySen, 100 * 210 + 140 * 422)
})

test('an electric one is charged by where it is plugged in', () => {
  const emas = ride('proton-e-mas-5-1')
  assert.deepEqual(suppliesFor(emas), ['home', 'ac', 'dc'])
  assert.ok(month(emas, 1500, 'home').energySen < month(emas, 1500, 'dc').energySen)
})

test('the first letter of a plate picks the road tax table', () => {
  const myvi = ride('perodua-myvi-3f')
  assert.equal(month(myvi, 1500, 'budi', 'QAA 1234').region, 'sarawak')
  assert.equal(month(myvi, 1500, 'budi', 'QAA 1234').taxYearSen, 7200)
  assert.equal(month(myvi, 1500, 'budi', '').region, 'peninsular')
})

test('every model in the catalogue has figures and a needle on the scale', () => {
  assert.equal(new Set(rides.map((r) => r.plate)).size, rides.length)
  assert.ok(everyModel().length > 1000)
  for (const { ride: r } of everyModel()) {
    assert.ok(r.goes > 2 && r.goes < 90, `${r.look} ${r.goes}`)
    assert.ok(r.tax.peninsular === null || r.tax.peninsular > 0, r.look)
    assert.equal(r.tax.sabah, r.tax.sarawak)
    assert.ok(regionOfPlate(r.plate), r.look)
    for (const supply of suppliesFor(r))
      for (const km of [KM.min, KM.start, KM.max]) {
        const m = month(r, km, supply)
        const at = needleAt(r, m)
        assert.ok(at > 0 && at <= 1 && Number.isFinite(m.senPerKm), `${r.look} ${supply} ${km}`)
      }
  }
})

test('a model with no engine size leaves its road tax blank', () => {
  const unknown = everyModel().filter(({ ride: r }) => r.tax.peninsular === null)
  assert.ok(unknown.length > 0)
  const m = month((unknown[0] as { ride: Ride }).ride, 1500)
  assert.equal(m.taxSen, null)
  assert.equal(m.totalSen, m.energySen + m.careSen)
})

test('nothing electric is charged for engine oil', () => {
  const electric = everyModel().filter(({ ride: r }) => r.grade === null)
  assert.ok(electric.some(({ ride: r }) => r.kind === 'motorcycle'))
  for (const { ride: r } of electric)
    assert.ok(!r.wears.some((w) => w.item === 'engine_oil' || w.item === 'service'), r.look)
})

test('what wears out is what the app watches from the first day', () => {
  const source = readFileSync(new URL('../../mobile/src/data/actions.ts', import.meta.url), 'utf8')
  const block = /const WATCHED = \{([\s\S]*?)\n\}/.exec(source)?.[1] ?? ''
  const app = Object.fromEntries(
    [...block.matchAll(/(\w+): \[([^\]]+)\]/g)].map(([, key, list]) => [
      key,
      [...(list ?? '').matchAll(/'(\w+)'/g)].map((m) => m[1]),
    ]),
  )
  assert.deepEqual(app, WATCHED)
})

test('a shape stands in for the same bodies as in the app', () => {
  const source = readFileSync(
    new URL('../../mobile/src/ui/VehicleArt.tsx', import.meta.url),
    'utf8',
  )
  const block = /const DRAWING[^{]*\{([\s\S]*?)\n\}/.exec(source)?.[1] ?? ''
  const app = Object.fromEntries([...block.matchAll(/(\w+): '(\w+)'/g)].map(([, k, v]) => [k, v]))
  assert.deepEqual(app, DRAWING)
})

test('the packed list opens to what was put in, and can be searched', () => {
  const every = everyModel()
  const packed = pack(every, makes, {} as Packed['shapes'])
  const list = unpack(JSON.parse(JSON.stringify(packed)), 'VJY 4827')
  for (const { model, ride: r } of every) {
    const opened = list.rideOf(model.id)
    assert.deepEqual(opened, r)
  }
  assert.equal(searchModels(list.catalogue, 'proton saga', 'car')[0]?.id, 'proton-saga')
  assert.equal(searchModels(list.catalogue, 'y15', 'motorcycle')[0]?.id, 'yamaha-y15zr')
})
