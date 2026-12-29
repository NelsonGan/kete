import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { formatRm, PAINTS, regionOfPlate, searchModels } from '@kete/shared'
import { pack, unpack, usualYear } from '../src/list.ts'
import { BORROWED, KM, monthOfDriving, needleAt, type Ride, suppliesFor } from '../src/model.ts'
import { builtRates, everyModel, jobs, makes, rides } from '../src/rides.ts'

/** Every engine of every shape of every model. */
const all = everyModel.flatMap(({ rides: r }) => r.flat())
const ride = (look: string): Ride => {
  const found = all.find((r) => r.look === look)
  assert.ok(found, look)
  return found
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
  const hilux = ride('toyota-hilux-8')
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
  assert.ok(everyModel.length > 1000 && all.length > 1800)
  for (const r of all) {
    assert.ok(r.goes > 2 && r.goes < 90, `${r.look} ${r.goes}`)
    assert.ok(r.tax.peninsular === null || r.tax.peninsular > 0, r.look)
    assert.equal(r.tax.sabah, r.tax.sarawak)
    assert.equal(regionOfPlate(r.plate), 'peninsular', r.look)
    // A real plate never has a number that begins with a nought.
    assert.match(r.plate, /^KETE 0\d{2}$/, r.look)
    for (const supply of suppliesFor(r))
      for (const km of [KM.min, KM.start, KM.max]) {
        const m = month(r, km, supply)
        const at = needleAt(r, m)
        assert.ok(at > 0 && at <= 1 && Number.isFinite(m.senPerKm), `${r.look} ${supply} ${km}`)
      }
  }
})

test('a model with no engine size leaves its road tax blank', () => {
  const unknown = all.filter((r) => r.tax.peninsular === null)
  assert.ok(unknown.length > 0)
  const m = month(unknown[0] as Ride, 1500)
  assert.equal(m.taxSen, null)
  assert.equal(m.totalSen, m.energySen + m.careSen)
})

test('nothing electric is charged for engine oil', () => {
  const electric = all.filter((r) => r.grade === null)
  assert.ok(electric.some((r) => r.kind === 'motorcycle'))
  for (const r of electric)
    assert.ok(!r.wears.some((w) => w.item === 'engine_oil' || w.item === 'service'), r.look)
})

const list = unpack(JSON.parse(JSON.stringify(pack(everyModel, makes))))

test('the packed list opens to what was put in, and can be searched', () => {
  for (const { model, rides: shapes } of everyModel)
    for (const [i, gen] of model.gens.entries())
      for (const r of shapes[i] ?? [])
        assert.deepEqual(list.ride(model.id, gen.from, r.engine), r, `${r.look} ${r.engine}`)
  assert.equal(list.ride('mazda-mx-5', 2023).look, 'mazda-mx-5-1')
  assert.equal(list.ride('mazda-mx-5', 2023, '2.0 soft top').look, 'mazda-mx-5-2')
  assert.equal(searchModels(list.catalogue, 'proton saga', 'car')[0]?.id, 'proton-saga')
  assert.equal(searchModels(list.catalogue, 'y15', 'motorcycle')[0]?.id, 'yamaha-y15zr')
})

test('a coupe, a van and a wagon are never shown as a sedan', () => {
  const shapes = new Map<string, string>(
    everyModel.flatMap(({ model, rides: r }) =>
      model.gens.map((gen, i): [string, string] => [gen.body, r[i]?.[0]?.drawing ?? '']),
    ),
  )
  assert.equal(shapes.get('coupe'), 'coupe')
  assert.equal(shapes.get('van'), 'van')
  assert.equal(shapes.get('wagon'), 'wagon')
  assert.equal(shapes.get('naked'), 'sport')
  for (const body of BORROWED)
    for (const paint of Object.keys(PAINTS))
      assert.ok(existsSync(new URL(`../public/shapes/${body}/${paint}.webp`, import.meta.url)))
})

test('a year picks the shape, and an engine what it costs', () => {
  const id = 'perodua-myvi'
  assert.equal(list.years(id, 2026)[0], 2026)
  assert.equal(list.years(id, 2026).at(-1), 2005)
  assert.equal(list.ride(id, 2026).look, 'perodua-myvi-3f')
  assert.equal(list.ride(id, 2012).look, 'perodua-myvi-2')
  assert.deepEqual(list.engines(id, 2012), ['1.3', '1.5'])
  assert.deepEqual(list.engines(id, 2009), ['1.3'])
  // An engine that year did not have gives way to the first one.
  assert.equal(list.ride(id, 2009, '1.5').engine, '1.3')
  assert.equal(list.ride(id, 2026, '1.3').tax.peninsular, 7000)
  // The app starts on the fourth newest, and so does the page.
  assert.equal(usualYear(list.years(id, 2026)), 2023)
  assert.equal(rides.find((r) => r.id === 'proton-saga')?.look, list.ride('proton-saga', 2023).look)
  // One shape since it came out, so its years are all the same.
  assert.deepEqual(list.years('yamaha-y15zr', 2026), [])
})
