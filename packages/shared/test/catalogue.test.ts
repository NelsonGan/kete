import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  type Catalogue,
  type CatalogueModel,
  corrected,
  drawnLook,
  findSpec,
  fromSpec,
  genIn,
  makesOf,
  type Spec,
  searchModels,
  specId,
  specOf,
  yearsOf,
} from '../src/index.ts'
import { myvi as vehicle } from './helpers.ts'

const engine = (label: string) => ({ label, power: 'petrol' as const })
const myvi: CatalogueModel = {
  id: 'perodua-myvi',
  make: 'perodua',
  name: 'Myvi',
  kind: 'car',
  n: 5,
  rank: 1,
  paint: 'white',
  gens: [
    {
      look: 'perodua-myvi-1',
      name: '1st gen',
      from: 2005,
      to: 2011,
      body: 'hatch',
      engines: [engine('1.3')],
    },
    {
      look: 'perodua-myvi-3',
      name: '3rd gen',
      from: 2018,
      body: 'hatch',
      engines: [engine('1.3'), engine('1.5')],
    },
  ],
}
const cars: Catalogue = {
  makes: [
    { id: 'perodua', name: 'Perodua', kind: ['car'], n: 9 },
    { id: 'proton', name: 'Proton', kind: ['car'], n: 8 },
  ],
  models: [
    myvi,
    {
      ...myvi,
      id: 'proton-e-mas-7',
      make: 'proton',
      name: 'e.MAS 7',
      alias: 'Geely Galaxy E5',
      rank: 2,
      gens: [
        { look: 'proton-e-mas-7-1', name: '', from: 2024, body: 'suv', engines: [engine('Prime')] },
      ],
    },
  ],
}
const names = (query: string) => searchModels(cars, query, 'car').map((m) => m.name)

test('found the way people type it', () => {
  assert.deepEqual(names('myvi'), ['Myvi'])
  assert.deepEqual(names('emas7'), ['e.MAS 7'])
  assert.deepEqual(names('proton e mas'), ['e.MAS 7'])
  assert.deepEqual(names(''), ['Myvi', 'e.MAS 7'])
  assert.deepEqual(names('geely galaxy'), ['e.MAS 7'])
  assert.deepEqual(names('vios'), [])
})

test('a year picks the shape, and one between two shapes picks the nearer', () => {
  assert.equal(genIn(myvi, 2023).look, 'perodua-myvi-3')
  assert.equal(genIn(myvi, 2008).look, 'perodua-myvi-1')
  assert.equal(genIn(myvi, 2012).look, 'perodua-myvi-1')
  assert.equal(yearsOf(myvi, 2026)[0], 2026)
  assert.ok(!yearsOf(myvi, 2026).includes(2014))
})

test('a saved vehicle finds its figures again, or nothing', () => {
  assert.equal(findSpec(cars, specId(genIn(myvi, 2023), engine('1.5')))?.engine.label, '1.5')
  assert.equal(findSpec(cars, 'perodua-myvi-9/1.5'), null)
})

test('an engine sold with another roof wears its own drawing', () => {
  const gen = genIn(myvi, 2023)
  const soft = { ...engine('1.5 soft top'), look: 'perodua-myvi-3s' }
  const open = { ...myvi, gens: [{ ...gen, engines: [engine('1.5 hard top'), soft] }] }
  const both = { ...cars, models: [open] }
  const lookFor = (id: string) => {
    const spec = findSpec(both, id)
    assert.ok(spec)
    return fromSpec(spec, 2023).look
  }
  assert.equal(lookFor(specId(gen, soft)), 'perodua-myvi-3s')
  assert.equal(lookFor(specId(gen, engine('1.5 hard top'))), gen.look)
  // One saved before there was a choice of roof keeps the drawing it had.
  assert.equal(lookFor(`${gen.look}/1.5`), gen.look)
  // Changing only the roof keeps an engine size the owner put right.
  const hard = findSpec(both, specId(gen, engine('1.5 hard top'))) as Spec
  const other = findSpec(both, specId(gen, soft)) as Spec
  const changed = corrected({ ...vehicle, ...fromSpec(hard, 2023), cc: 1496 }, hard, other, 2023)
  assert.equal(changed.cc, 1496)
  assert.equal(changed.look, 'perodua-myvi-3s')
})

test('a version with no drawing borrows the closest one of the same model', () => {
  const drawn = { 'perodua-myvi-1': 'a', 'perodua-myvi-3f': 'b', 'byd-atto-3-2': 'c' }
  assert.equal(drawnLook('perodua-myvi-3f', drawn), 'perodua-myvi-3f')
  assert.equal(drawnLook('perodua-myvi-3f2', drawn), 'perodua-myvi-3f')
  assert.equal(drawnLook('perodua-myvi-1f', drawn), 'perodua-myvi-1')
  assert.equal(drawnLook('byd-atto-3-1', drawn), 'byd-atto-3-2')
  assert.equal(drawnLook('byd-atto-2-1', drawn), null)
  assert.equal(drawnLook('mazda-mx-5-1', drawn), null)
  const more = { ...drawn, 'nissan-fairlady-z-1': 'd' }
  assert.equal(drawnLook('lotus-elise-1', more, 'coupe'), 'nissan-fairlady-z-1')
  assert.equal(drawnLook('kia-rio-1', more, 'sedan'), null)
})

test('makes come in the order of the kind being picked', () => {
  const of = (make: string, kind: 'car' | 'motorcycle', n: number, rank: number) =>
    ({ ...myvi, id: `${make}-${rank}`, make, kind, n, rank }) as CatalogueModel
  const both: Catalogue = {
    makes: ['honda', 'bmw', 'yamaha'].map((id) => ({ id, name: id, kind: ['car'], n: 0 })),
    models: [
      of('bmw', 'car', 9, 1),
      of('honda', 'car', 6, 2),
      of('honda', 'car', 6, 3),
      of('yamaha', 'motorcycle', 0, 1),
      of('honda', 'motorcycle', 0, 2),
      of('bmw', 'motorcycle', 0, 3),
    ],
  }
  const ids = (kind: 'car' | 'motorcycle') => makesOf(both, kind).map((m) => m.id)
  assert.deepEqual(ids('car'), ['honda', 'bmw'])
  assert.deepEqual(ids('motorcycle'), ['yamaha', 'honda', 'bmw'])
})

const catalogue: Catalogue = { makes: [], models: [] } as unknown as Catalogue
const spec = (id: string, label: string, extra: object = {}): Spec => {
  const e = { label, power: 'petrol' as const, cc: 1_496, tank: 36_000, ...extra }
  const gen = { look: `${id}-1`, name: '', from: 2018, body: 'hatch' as const, engines: [e] }
  return specOf(catalogue, { ...myvi, id, name: id, gens: [gen] }, gen, e)
}
const kept = (s: Spec, year = 2023) => ({
  ...vehicle,
  ...fromSpec(s, year),
  ev_plate: false,
  charges_at: null,
})

test('correcting the year keeps what the driver set by hand', () => {
  const was = spec('myvi', '1.5')
  const mine = { ...kept(was), grade: '97' as const, tank_ml: 40_000, saloon: true, cc: 1_500 }
  const now = corrected(mine, was, spec('myvi', '1.5'), 2024)
  assert.deepEqual(
    [now.year, now.grade, now.tank_ml, now.saloon, now.cc],
    [2024, '97', 40_000, true, 1_500],
  )
})

test('another engine brings its own size, another model brings everything', () => {
  const was = spec('myvi', '1.5')
  const mine = { ...kept(was), grade: '97' as const, tank_ml: 40_000, cc: 1_500 }
  const smaller = corrected(mine, was, spec('myvi', '1.3', { cc: 1_329 }), 2023)
  assert.deepEqual([smaller.cc, smaller.grade, smaller.tank_ml], [1_329, '97', 40_000])
  const other = corrected(mine, was, spec('axia', '1.0', { cc: 998, tank: 33_000 }), 2023)
  assert.deepEqual([other.cc, other.grade, other.tank_ml], [998, '95', 33_000])
})

test('the hybrid of the same model keeps the grade and road tax class, not the tank', () => {
  const was = spec('vios', '1.5')
  const mine = { ...kept(was), grade: '97' as const, tank_ml: 43_000, saloon: false }
  const hybrid = spec('vios', '1.5 Hybrid', { power: 'hybrid', saloon: true })
  const now = corrected(mine, was, hybrid, 2026)
  assert.deepEqual([now.power, now.grade, now.saloon, now.tank_ml], ['hybrid', '97', false, 36_000])
})

test('a battery typed in stays when the catalogue has none', () => {
  const was = spec('i7', 'xDrive60', { power: 'ev', cc: undefined, tank: undefined })
  const mine = { ...kept(was), ev_plate: false, charges_at: 'dc' as const, battery_wh: 101_700 }
  const now = corrected(mine, was, was, 2024)
  assert.deepEqual([now.battery_wh, now.ev_plate, now.charges_at], [101_700, false, 'dc'])
})

test('the plate and charger follow what it runs on', () => {
  const petrol = spec('myvi', '1.5')
  const ev = spec('atto', 'EV', { power: 'ev', cc: undefined, tank: undefined, battery: 60_480 })
  const plugged = corrected(kept(petrol), petrol, ev, 2023)
  assert.deepEqual(
    [plugged.ev_plate, plugged.charges_at, plugged.grade, plugged.tank_ml, plugged.battery_wh],
    [true, 'home', null, null, 60_480],
  )
  const back = corrected(plugged, ev, petrol, 2023)
  assert.deepEqual([back.ev_plate, back.charges_at, back.battery_wh], [false, null, null])
})
