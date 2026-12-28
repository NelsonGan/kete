import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  type Catalogue,
  type CatalogueModel,
  drawnLook,
  findSpec,
  genIn,
  makesOf,
  searchModels,
  specId,
  yearsOf,
} from '../src/index.ts'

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
