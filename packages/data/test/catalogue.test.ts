import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  BODIES,
  type CatalogueModel,
  GRADES,
  genIn,
  PAINTS,
  POWERS,
  searchModels,
  VEHICLE_KINDS,
} from '@kete/shared'
import { catalogue } from '../src/catalogue.ts'

const { makes } = catalogue
const models: (CatalogueModel & { alias?: string })[] = catalogue.models
const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8')
const cars = models.filter((m) => m.kind === 'car')
const bikes = models.filter((m) => m.kind === 'motorcycle')
const looks = models.flatMap((m) =>
  m.gens.flatMap((g) => [g.look, ...g.engines.flatMap((e) => e.look ?? [])]),
)

test('unique makes, models and drawings in the same order as the drawing list', () => {
  for (const ids of [makes.map((m) => m.id), models.map((m) => m.id), looks]) {
    assert.equal(ids.length, new Set(ids).size)
    for (const id of ids) assert.match(id, /^[a-z0-9]+(-[a-z0-9]+)*$/)
  }
  const rows = read('../research/catalogue/looks.csv').trim().split('\n').slice(1)
  assert.deepEqual(
    rows.map((line) => line.split(',')[0]),
    looks,
  )
  for (const m of models) {
    assert.ok(
      makes.some((make) => make.id === m.make && make.kind.includes(m.kind)),
      m.id,
    )
    assert.ok(VEHICLE_KINDS.some((kind) => kind === m.kind))
    assert.ok(Object.hasOwn(PAINTS, m.paint))
    assert.ok(m.gens.length)
    const years = new Set<string>()
    for (const g of m.gens) {
      assert.ok(g.look.startsWith(`${m.id}-`))
      assert.ok(
        BODIES.some((body) => body === g.body),
        g.look,
      )
      assert.ok(Number.isInteger(g.from) && (g.to ?? Infinity) >= g.from, g.look)
      assert.ok(g.engines.length)
      assert.ok(!('source' in g))
      for (const e of g.engines) {
        assert.ok(e.label)
        if (e.look) assert.ok(e.look.startsWith(`${m.id}-`), e.look)
        assert.ok(POWERS.some((power) => power === e.power))
        if (e.grade) assert.ok(GRADES.some((grade) => grade === e.grade))
        for (let y = g.from; y <= (g.to ?? 2100); y++) {
          const key = `${y} ${e.label}`
          assert.ok(!years.has(key), `${m.id} ${key}`)
          years.add(key)
        }
      }
    }
  }
})

test('car and motorcycle ranks are independent and reflect surviving registrations', () => {
  for (const list of [cars, bikes])
    for (const [index, model] of list.entries()) assert.equal(model.rank, index + 1)
  assert.deepEqual(
    makes.slice(0, 5).map((m) => m.id),
    ['perodua', 'proton', 'toyota', 'honda', 'nissan'],
  )
  assert.deepEqual(
    cars.slice(0, 6).map((m) => m.id),
    ['perodua-myvi', 'proton-saga', 'perodua-axia', 'perodua-bezza', 'perodua-alza', 'toyota-vios'],
  )
  assert.ok(model('perodua-alza').n < model('toyota-vios').n)
  assert.equal(cars[0]?.n, 1_611_803)
  assert.equal(bikes[0]?.make, 'yamaha')
  assert.equal(bikes.flatMap((m) => m.gens).length, 131)
  assert.ok(bikes.every((m) => m.n === 0))
})

test('JPJ makes with at least 50 registrations survive under their retail names', () => {
  // Excludes commercial vehicles and chassis-only records from BAW, Boon Koon, Foday, Hicom and Yangtse.
  const expected = `
alfa-romeo aston-martin audi bmw byd bentley bison borgward cam changan chery chevrolet chrysler
ds-automobiles daewoo daihatsu daimler denza dodge dong-feng farid ferrari fiat ford foton gac
go-auto higer honda huanghai hummer hyundai infiniti isuzu jac jaecoo jaguar jeep jetour jinbei
joylong kia king-long-xiamen lmg lamborghini land-rover leapmotor lexus lotus mg mg-rover mahindra
maserati maxus mazda mclaren mitsubishi mitsuoka naza neta nissan opel perodua peugeot pinzgauer
porsche proton renault rover saab shineray ssangyong subaru suzuki td-cars tata tesla toyota
volkswagen volvo xiamen zxauto zeekr citroen aion gwm jmc mercedes-benz mini rolls-royce skoda
smart wuling xpeng`
  for (const id of expected.trim().split(/\s+/))
    assert.ok(
      cars.some((m) => m.make === id),
      id,
    )
  assert.match(model('hyundai-atos').alias ?? '', /Inokom/)
  assert.match(model('kia-forte').alias ?? '', /Naza/)
  assert.match(model('jaecoo-j7').alias ?? '', /Chery/)
})

test('top 200 generation dimensions and powertrains, tracking unresolved tank evidence', () => {
  const missing = new Set<string>()
  for (const m of cars.slice(0, 200)) {
    for (const g of m.gens) {
      assert.equal(g.dims?.length, 3, g.look)
      assert.ok(g.dims?.every((x) => Number.isInteger(x) && x > 1000))
      for (const e of g.engines) {
        if (e.power === 'ev') assert.ok(e.kw && e.battery, g.look)
        else {
          assert.ok(e.cc, g.look)
          if (!e.tank) missing.add(m.id)
          else assert.ok(Number.isInteger(e.tank) && e.tank >= 10000, g.look)
        }
      }
    }
  }
  assert.deepEqual(
    [...missing],
    [
      'toyota-hilux',
      'toyota-hiace',
      'toyota-unser',
      'honda-odyssey',
      'nissan-urvan',
      'isuzu-invader',
      'chery-eastar',
      'honda-stepwgn',
      'foton-view',
    ],
  )
})

test('researched generations have source pages and the next 200 have engine sizes where available', () => {
  const inputs: Record<string, { source: string[] }[]> = JSON.parse(
    read('../research/catalogue/generations.json'),
  )
  for (const m of cars) {
    const rows = inputs[m.id]
    if (!rows) continue
    assert.equal(rows.length, m.gens.length)
    for (const row of rows) {
      assert.ok(row.source.length)
      for (const url of row.source) assert.match(url, /^https?:\/\//)
    }
  }
  const unknown = cars
    .slice(200, 400)
    .filter((m) => m.gens.some((g) => !g.engines.some((e) => e.cc || e.kw)))
  assert.deepEqual(
    unknown.map((m) => m.id),
    [
      'jinbei-era',
      'king-long-xiamen-placer',
      'farid-placer-x',
      'go-auto-yukon-xl',
      'joylong-era-commuter',
    ],
  )
})

function model(id: string) {
  const m = models.find((m) => m.id === id)
  assert.ok(m, id)
  return m
}

function at(id: string, year: number) {
  const m = model(id)
  assert.ok(searchModels(catalogue, m.name, m.kind).some((r) => r.id === id))
  const gen = genIn(m, year)
  assert.ok(gen.from <= year && year <= (gen.to ?? Infinity), `${id} ${year}`)
  return gen.engines
}

test('common year and engine choices retain their actual units', () => {
  for (const [id, year, cc, tank] of [
    ['perodua-myvi', 2023, 1496, 36000],
    ['proton-saga', 2009, 1332, 40000],
    ['perodua-kancil', 2003, 847, 32000],
    ['proton-wira', 2001, 1468, 50000],
    ['toyota-hilux', 2021, 2393, 80000],
    ['toyota-vellfire', 2019, 2494, 75000],
    ['honda-hr-v', 2018, 1799, 50000],
    ['jaecoo-j7', 2024, 1598, 51000],
    ['honda-ex5', 2019, 109, 4300],
    ['yamaha-y15zr', 2022, 150, 4200],
  ] as const) {
    assert.ok(
      at(id, year).some((e) => e.cc === cc && e.tank === tank),
      id,
    )
  }
  assert.ok(at('proton-e-mas-5', 2026).some((e) => e.kw === 85 && e.battery === 40200))
  assert.ok(at('byd-atto-3', 2024).some((e) => e.kw === 150 && e.battery))
  assert.equal(at('yamaha-y15zr', 2022)[0]?.oilKm, 3000)
  assert.equal(at('honda-ex5', 2019)[0]?.drive, 'chain')
})
