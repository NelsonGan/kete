import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { formatRm, regionOfPlate, roadTaxSen } from '@kete/shared'
import { KM, monthOfDriving, needleAt, type Ride, suppliesFor } from '../src/model.ts'
import { builtRates, jobs, rides, WATCHED } from '../src/rides.ts'

const ride = (look: string): Ride => {
  const found = rides.find((r) => r.look === look)
  assert.ok(found, look)
  return found
}
const month = (r: Ride, km: number, supply = suppliesFor(r)[0], plate = r.plate) =>
  monthOfDriving(r, { km, supply: supply ?? 'budi', plate }, builtRates, jobs)

test('a Myvi at the pump, to the sen', () => {
  const myvi = ride('perodua-myvi-3f')
  // The maker says 21.1 km/L, and four fifths of that is what the app expects.
  assert.equal(myvi.goes, 16.9)
  const m = month(myvi, 1500)
  assert.equal(m.units, 88_757)
  assert.equal(m.energySen, Math.round((88_757 / 1000) * 199))
  assert.equal(m.past, null)
  assert.equal(m.taxYearSen, 9000)
  assert.equal(m.totalSen, m.energySen + m.careSen + m.taxSen)
  assert.equal(formatRm(month(myvi, 1500, 'market').energySen), 'RM299.11')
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

test('every vehicle has figures, a plate of its own and a needle on the scale', () => {
  assert.equal(new Set(rides.map((r) => r.plate)).size, rides.length)
  for (const r of rides) {
    assert.ok(r.goes > 4 && r.goes < 60, r.look)
    assert.ok(r.tax.peninsular > 0, r.look)
    assert.ok(regionOfPlate(r.plate), r.look)
    for (const supply of suppliesFor(r))
      for (const km of [KM.min, KM.start, KM.max]) {
        const m = month(r, km, supply)
        const at = needleAt(r, m)
        assert.ok(at > 0 && at <= 1 && Number.isFinite(m.senPerKm), `${r.look} ${supply} ${km}`)
      }
  }
  assert.ok(typeof roadTaxSen === 'function')
})

test('what wears out is what the app watches from the first day', () => {
  const source = readFileSync(
    new URL('../../mobile/src/data/actions.ts', import.meta.url),
    'utf8',
  )
  const block = /const WATCHED = \{([\s\S]*?)\n\}/.exec(source)?.[1] ?? ''
  const app = Object.fromEntries(
    [...block.matchAll(/(\w+): \[([^\]]+)\]/g)].map(([, key, list]) => [
      key,
      [...(list ?? '').matchAll(/'(\w+)'/g)].map((m) => m[1]),
    ]),
  )
  assert.deepEqual(app, WATCHED)
})
