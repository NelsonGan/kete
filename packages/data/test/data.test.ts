import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  findRoute,
  notOn,
  officialService,
  quotaLitres,
  roadTaxSen,
  serviceListsFor,
  serviceVisits,
  type Vehicle,
} from '@kete/shared'
import { catalogue } from '../src/catalogue.ts'
import { highways } from '../src/highways.ts'
import { careJobs, cityTolls, reference, weatherAreas } from '../src/index.ts'
import { servicePrices } from '../src/service-prices.ts'

const tax = (v: Partial<Vehicle>) =>
  roadTaxSen(
    {
      kind: 'car',
      power: 'petrol',
      body: 'hatch',
      cc: null,
      motor_kw: null,
      region: 'peninsular',
      saloon: null,
      ...v,
    },
    reference.roadTax,
  )

test('road tax for vehicles people know', () => {
  assert.equal(tax({ cc: 1496 }), 9_000) // Myvi 1.5
  assert.equal(tax({ cc: 1332, body: 'sedan' }), 7_000) // Saga
  assert.equal(tax({ cc: 1798, body: 'sedan' }), 27_920) // Civic 1.8
  assert.equal(tax({ cc: 1798, body: 'suv' }), 35_940) // the same engine in an SUV
  assert.equal(tax({ cc: 1798, body: 'suv', saloon: true }), 27_920) // registered as a saloon
  assert.equal(tax({ kind: 'motorcycle', body: 'kapcai', cc: 125 }), 200)
  assert.equal(tax({ kind: 'motorcycle', body: 'sport', cc: 399 }), 18_000)
})

test('electric road tax matches the published examples', () => {
  const ev = (kw: number) => tax({ power: 'ev', motor_kw: kw })
  // Dolphin, e-Lite, Atto 3 / QV-E, e.MAS 7, Model 3, Model Y, Seal Performance.
  assert.deepEqual(
    [70, 100, 150, 160, 208, 220, 390].map(ev),
    [4_000, 7_000, 16_000, 18_000, 28_000, 30_500, 96_500],
  )
  assert.equal(ev(85), 6_000) // e.MAS 5, on the design board
  assert.equal(tax({ kind: 'motorcycle', power: 'ev', motor_kw: 11 }), 600)
})

test('the quota follows its history', () => {
  assert.equal(quotaLitres(reference.budi95.quota, '2026-03'), 300)
  assert.equal(quotaLitres(reference.budi95.quota, '2026-08'), 200)
  assert.equal(quotaLitres(reference.budi95.quota, '2026-12'), 300)
})

test('routes people drive: distance, toll and expressways', () => {
  const route = (from: string, to: string) => {
    const found = findRoute(highways, from, to)
    assert.ok(found, `${from} to ${to}`)
    return found
  }
  const penang = route('kl', 'butterworth')
  assert.ok(penang.km > 330 && penang.km < 380, String(penang.km))
  assert.ok(Math.abs(penang.tollSen - 3_551) < 120, String(penang.tollSen))
  assert.deepEqual(penang.highways[0], 'E1')
  assert.ok(penang.stops.length >= 4)
  assert.ok(penang.stops.every((s, i, all) => i === 0 || s.atKm >= (all[i - 1]?.atKm ?? 0)))

  const johor = route('kl', 'johor-bahru')
  assert.ok(johor.km > 300 && johor.km < 370, String(johor.km))
  assert.ok(johor.highways.includes('E2'))
  assert.ok(route('kl', 'kuala-terengganu').highways.includes('E8'))
  assert.ok(route('dungun', 'kuala-terengganu').km < 85)
  assert.ok(route('kl', 'lumut').hours < 3.2)
})

test('every town on each side of the sea can be reached from its capital', () => {
  for (const place of highways.places) {
    const start = ['Sabah', 'Sarawak'].includes(place.state)
      ? place.state === 'Sabah'
        ? 'kota-kinabalu'
        : 'kuching'
      : 'kl'
    if (place.id !== start) assert.ok(findRoute(highways, start, place.id), place.id)
  }
})

test('jobs, prices, tolls and weather areas are usable', () => {
  assert.ok(careJobs.every((j) => j.car || j.motorcycle))
  assert.ok(careJobs.find((j) => j.id === 'chain_lube')?.motorcycle)
  assert.ok(cityTolls.every((t) => t.sen >= 0 && t.sen < 3_000))
  assert.equal(weatherAreas.length, 168)
})

/** The makers' own sites and their distributors'. A dealer's or a magazine's is not one. */
const OFFICIAL = [
  'www.perodua.com.my',
  'www.proton.com',
  'emas.proton.com',
  'www.honda.com.my',
  'www.toyota.com.my',
  'nissan.com.my',
  'www.mitsubishi-motors.com.my',
  'www.hyundai.com',
  'www.volkswagen.com.my',
  'pickuptruck.isuzu.net.my',
  'www.chery.my',
  'www.omodajaecoo.com.my',
  'www.gwm.com.my',
  'www.mgmalaysia.com',
  'gacmotor.com.my',
  'zcms.zeekrlife.com',
  'cdn.kawasaki.com.my',
  'mazda.com.my',
  'byd.simemotors.my',
  'www.kia.com',
  'www.subaru.asia',
]

test('service prices come from the makers and nobody else', () => {
  for (const { source, make } of [...servicePrices.lists, ...servicePrices.plans]) {
    assert.ok(OFFICIAL.includes(new URL(source).hostname), `${make}: ${source}`)
  }
})

test('every service price list is for a car in the catalogue and reads in order', () => {
  const names = new Map(catalogue.makes.map((m) => [m.id, m.name]))
  const cars = new Set(catalogue.models.map((m) => `${names.get(m.make)} ${m.name}`))
  const jobs = new Set(careJobs.map((j) => j.id))
  for (const list of servicePrices.lists) {
    const name = `${list.make} ${list.model} ${list.name}`
    assert.ok(cars.has(`${list.make} ${list.model}`), name)
    const same = servicePrices.lists.filter(
      (l) =>
        l.make === list.make &&
        l.model === list.model &&
        l.name === list.name &&
        l.from === list.from &&
        l.region === list.region,
    )
    assert.equal(same.length, 1, `${name} is there twice`)
    const kms = list.visits.map((v) => v[0])
    assert.deepEqual(
      kms,
      [...new Set(kms)].sort((a, b) => a - b),
      name,
    )
    assert.ok(kms.length >= 4, name)
    const months = list.visits.flatMap((v) => (v[1] === null ? [] : [v[1]]))
    assert.ok(
      months.every((m, i) => m > 0 && m > (months[i - 1] ?? 0)),
      `${name}: ${months}`,
    )
    for (const job of list.extra ?? []) assert.ok(jobs.has(job), `${name}: ${job}`)
    for (const [part] of list.parts) assert.ok(part.trim(), name)
    for (const [, job] of list.parts) assert.ok(job === null || jobs.has(job), `${name}: ${job}`)
  }
})

test('the lines of a service come to the total the maker printed', () => {
  let itemised = 0
  for (const list of servicePrices.lists) {
    for (const visit of serviceVisits(list)) {
      if (visit.sen) assert.ok(visit.sen > 2_000 && visit.sen < 1_000_000, list.source)
      const priced = visit.parts.filter((p) => p.sen !== null)
      if (!visit.sen || !priced.length) continue
      const lines = priced.reduce((sum, p) => sum + (p.sen ?? 0), 0)
      const sum = lines + visit.labourSen + visit.taxSen - visit.offSen
      assert.ok(Math.abs(sum - visit.sen) <= 3, `${list.source} at ${visit.km}: ${sum}`)
      itemised += 1
    }
  }
  assert.ok(itemised > 6_000)
})

test('every plan is for a car in the catalogue, at a price for some years', () => {
  const names = new Map(catalogue.makes.map((m) => [m.id, m.name]))
  const cars = new Set(catalogue.models.map((m) => `${names.get(m.make)} ${m.name}`))
  const jobs = new Set(careJobs.map((j) => j.id))
  for (const plan of servicePrices.plans) {
    const name = `${plan.make} ${plan.model} ${plan.name}`
    assert.ok(cars.has(`${plan.make} ${plan.model}`), name)
    assert.ok(plan.sen >= 50_000 && plan.sen <= 3_000_000, name)
    assert.ok(plan.months || plan.toKm, name)
    for (const job of plan.jobs ?? []) assert.ok(jobs.has(job), `${name}: ${job}`)
  }
  const cx5 = servicePrices.plans.find((p) => p.model === 'CX-5' && p.name === '2.5')
  assert.equal(cx5?.sen, 290_000)
  const atto = servicePrices.plans.filter(
    (p) => p.model === 'Atto 3' && p.name === 'Ultra Standard',
  )
  assert.deepEqual(
    atto.map((p) => p.sen),
    [168_800, 388_800, 488_800],
  )
})

test('no visit is missing from the middle of a list, and none costs what no service does', () => {
  // Their own sheets go from 168,000 to 196,000 km.
  const uneven = ['MG MG4', 'MG ZS EV', 'MG Cyberster']
  for (const list of servicePrices.lists) {
    const name = `${list.make} ${list.model} ${list.name}`
    const kms = list.visits.map((v) => v[0])
    // Toyota and Isuzu print the kilometres of each size of service apart.
    if (
      !['Toyota', 'Isuzu'].includes(list.make) &&
      !uneven.includes(`${list.make} ${list.model}`)
    ) {
      const from = kms.findIndex((km) => km >= 10_000)
      const steps = kms.slice(from + 1).map((km, i) => km - (kms[from + i] as number))
      assert.equal(new Set(steps.slice(1)).size, 1, `${name}: ${kms}`)
    }
    const paid = serviceVisits(list).flatMap((v) => (v.sen ? [v.sen] : []))
    if (!paid.length) continue
    const typical = [...paid].sort((a, b) => a - b)[Math.floor(paid.length / 2)] as number
    assert.ok(Math.max(...paid) < typical * 25, `${name}: ${Math.max(...paid)}`)
  }
})

test('figures checked by eye against the makers’ sheets', () => {
  const sen = (make: string, model: string, name: string, km: number) => {
    const list = servicePrices.lists.find(
      (l) => l.make === make && l.model === model && l.name === name && l.region !== 'east',
    )
    assert.ok(list, `${make} ${model} ${name}`)
    return serviceVisits(list).find((v) => v.km === km)?.sen
  }
  assert.equal(sen('Honda', 'City', '1.5', 100_000), 72_892)
  assert.equal(sen('Perodua', 'Ativa', '', 20_000), 30_488)
  assert.equal(sen('Jaecoo', 'J7', '2WD', 60_000), 129_090)
  assert.equal(sen('Volkswagen', 'Tayron', 'Elegance', 120_000), 447_444)
  assert.equal(sen('Nissan', 'Navara', 'facelift 2.5 diesel AT', 80_000), 242_010)
  assert.equal(sen('Kawasaki', 'Z250', 'ABS', 24_000), 105_220)
  assert.equal(sen('Zeekr', '009', 'Executive FWD', 80_000), 273_460)
  assert.equal(sen('MG', 'MG HS', '', 80_000), 111_160)
  assert.equal(sen('GAC', 'M8', 'PHEV', 60_000), 169_750)
  assert.equal(sen('Omoda', 'C9', '2WD', 110_000), 38_550)
  assert.equal(sen('Omoda', 'C9', '2WD', 120_000), 166_320)
  assert.equal(sen('Jaecoo', 'J8', '2WD', 60_000), 160_120)
  assert.equal(sen('Mitsubishi', 'Outlander', '2.4', 60_000), 97_866)
  assert.equal(sen('Toyota', 'Avanza', '1.5S/1.5G/1.5E (Auto) (F654)', 40_000), 74_800)
})

test('island rates keep small engines at the base rate and halve larger engines and EVs', () => {
  for (const region of ['langkawi', 'labuan'] as const) {
    assert.equal(tax({ region, cc: 1000 }), 2000)
    assert.equal(tax({ region, cc: 1496 }), region === 'langkawi' ? 4500 : 3600)
    assert.equal(tax({ region, power: 'ev', motor_kw: 100 }), 3500)
    assert.equal(tax({ region, kind: 'motorcycle', cc: 150 }), 200)
    const mainland = region === 'langkawi' ? 'peninsular' : 'sabah'
    const bike = { kind: 'motorcycle', cc: 151 } as const
    assert.equal(tax({ ...bike, region }), Number(tax({ ...bike, region: mainland })) / 2)
  }
})

test('reminders are hidden for exactly the parts a kind of car does not have', () => {
  for (const power of ['petrol', 'hybrid', 'phev', 'diesel', 'ev'] as const) {
    const none = notOn({ kind: 'car', power, body: 'hatch' })
    none.delete('service')
    const without = careJobs.filter((j) => j.car && !j.car.powers.includes(power)).map((j) => j.id)
    assert.deepEqual([...none].sort(), without.sort(), power)
  }
})

test('picture sheets start with the free first visit, and months are read where printed', () => {
  for (const list of servicePrices.lists) {
    const name = `${list.make} ${list.model} ${list.name}`
    if (['Omoda', 'Jaecoo'].includes(list.make)) assert.equal(list.visits[0]?.[0], 1_000, name)
    if (['Volkswagen', 'Honda', 'Mitsubishi', 'Hyundai'].includes(list.make))
      assert.ok(list.visits.filter((v) => v[1] !== null).length >= 4, name)
  }
  const np300 = servicePrices.lists.find((l) => l.name.startsWith('NP300'))
  assert.deepEqual(
    np300?.visits.slice(0, 5).map((v) => v[1]),
    [1, 3, 6, 12, 18],
  )
})

test('what is charged on top is not listed as included', () => {
  for (const list of servicePrices.lists) {
    for (const [name, job] of list.parts) {
      assert.ok(!job || !list.extra?.includes(job), `${list.source}: ${name}`)
    }
  }
  const vios = servicePrices.lists.find((l) => l.name.includes('NGC102'))
  assert.deepEqual(vios?.extra, ['spark_plugs', 'coolant', 'transmission', 'fuel_filter'])
})

test('no price is named where the maker also has a free or another version', () => {
  const at = (make: string, model: string, year: number, km: number, more: Partial<Vehicle> = {}) =>
    officialService(
      {
        kind: 'car',
        power: 'petrol',
        region: 'peninsular',
        make,
        model,
        year,
        cc: null,
        ...more,
      } as Vehicle,
      km,
      servicePrices.lists,
    )
  assert.equal(at('Nissan', 'Serena', 2024, 10_000, { power: 'hybrid' }), null)
  assert.equal(at('Nissan', 'Almera', 2023, 7_000), null)
  assert.equal(at('GAC', 'M8', 2025, 10_000, { power: 'phev' }), null)
  assert.equal(at('Nissan', 'Navara', 2023, 80_000, { power: 'diesel' }), null)
  assert.equal(at('Honda', 'City', 2023, 40_000, { cc: 1_498 })?.sen, 61_820)
})

test('the cars that were once given another car’s price', () => {
  const lists = servicePrices.lists
  const car = (more: Partial<Vehicle>) =>
    ({ kind: 'car', power: 'petrol', region: 'peninsular', ...more }) as Vehicle
  const first = (v: Vehicle) => serviceListsFor(v, lists)[0]?.name
  const civic = car({ make: 'Honda', model: 'Civic', year: 2012, cc: 1_798 })
  assert.equal(officialService(civic, 10_000, lists), null)
  const turbo = car({ make: 'Honda', model: 'Civic', year: 2026, cc: 1_498 })
  assert.equal(officialService(turbo, 10_000, lists), null)
  const j8 = car({ make: 'Jaecoo', model: 'J8', year: 2025, cc: 1_998 })
  assert.equal(officialService(j8, 60_000, lists), null)
  const fortuner = { make: 'Toyota', model: 'Fortuner', year: 2021, cc: 2_755 }
  assert.equal(officialService(car({ ...fortuner, power: 'diesel' }), 15_000, lists), null)
  const outlander = car({ make: 'Mitsubishi', model: 'Outlander', year: 2018, cc: 2_360 })
  assert.equal(first(outlander), '2.4')
  const serena = car({ make: 'Nissan', model: 'Serena', year: 2024, cc: 1_997, power: 'hybrid' })
  assert.equal(first(serena), 'facelift 2.0 CVT')
  const sentra = car({ make: 'Nissan', model: 'Sentra', year: 2010, cc: 1_597 })
  assert.equal(officialService(sentra, 20_000, lists), null)
})
