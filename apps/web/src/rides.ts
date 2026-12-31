import { careJobs, reference } from '@kete/data'
import { catalogue } from '@kete/data/catalogue'
import {
  type CareJob,
  type CatalogueEngine,
  type CatalogueGen,
  type CatalogueModel,
  firstCare,
  lookOf,
  monthOf,
  PAINTS,
  quotaLitres,
  type Region,
  roadTaxSen,
  startOfDate,
  summarise,
  type Vehicle,
} from '@kete/shared'
import sizes from '../../mobile/assets/vehicles/sizes.json' with { type: 'json' }
import prices from '../../mobile/src/data/prices.json' with { type: 'json' }
import aspects from './aspects.json' with { type: 'json' }
import { type Entry, pack, unpack, usualYear } from './list.ts'
import { isBorrowed, type Rates, type Ride, shapeOf } from './model.ts'

const [week] = prices
if (!week) throw new Error('Missing bundled pump prices')
const weekStart = startOfDate(week.date)

/** Length over height of each picture `scripts/art.ts` drew, by look or by shape. */
const known: Record<string, number> = aspects

/**
 * One tap away, commonest first with an electric one and a motorcycle near the front.
 * No plate is anybody's: JPJ issues no number that begins with a nought.
 */
const CHOSEN: [id: string, plate: string][] = [
  ['perodua-myvi', 'KETE 048'],
  ['proton-e-mas-5', 'KETE 052'],
  ['yamaha-y15zr', 'KETE 030'],
  ['proton-saga', 'KETE 022'],
  ['perodua-axia', 'KETE 061'],
  ['honda-ex5', 'KETE 073'],
]
/** What a vehicle picked from the whole list wears until its owner types theirs. */
const PLATE = 'KETE 012'

function rideOf(model: CatalogueModel, gen: CatalogueGen, engine: CatalogueEngine): Ride {
  const look = lookOf(gen, engine)
  const plate = CHOSEN.find(([id]) => id === model.id)?.[1] ?? PLATE
  const ev = engine.power === 'ev'
  const [length = 4000] = gen.dims ?? []
  const drawing = shapeOf(gen.body)
  const vehicle = (region: Region): Vehicle => ({
    id: look,
    garage_id: '',
    kind: model.kind,
    power: engine.power,
    plate,
    ev_plate: ev,
    name: null,
    make: model.make,
    model: model.name,
    year: gen.from,
    catalogue_id: null,
    body: gen.body,
    cc: engine.cc ?? null,
    motor_kw: engine.kw ?? null,
    tank_ml: engine.tank ?? null,
    battery_wh: engine.battery ?? null,
    grade: engine.grade ?? null,
    look,
    paint: PAINTS[model.paint],
    custom: null,
    face: 'kuning',
    region,
    saloon: engine.saloon ?? null,
    start_km: 0,
    start_at: 0,
    daily_km: null,
    charges_at: null,
    road_tax_until: null,
    insurance_until: null,
    insurer: null,
    ncd_percent: null,
    claim_sen: null,
    person_id: null,
    archived_at: null,
    sort: 0,
  })
  const summary = summarise({
    vehicle: vehicle('peninsular'),
    entries: [],
    reminders: [],
    now: weekStart,
    claimed: { kmPerL: engine.kmPerL, rangeKm: engine.range },
  })
  const economy = ev ? summary.kmPerKwh : summary.kmPerL
  const tax = (region: Region) => roadTaxSen(vehicle(region), reference.roadTax)
  return {
    id: model.id,
    look,
    name: model.name,
    make: catalogue.makes.find((m) => m.id === model.make)?.name ?? '',
    engine: engine.label,
    kind: model.kind,
    goes: economy.value,
    typical: economy.from === 'typical',
    grade: ev ? null : (engine.grade ?? (engine.power === 'diesel' ? 'diesel' : '95')),
    face: ev
      ? 'malam'
      : model.kind === 'motorcycle'
        ? 'perak'
        : engine.grade === 'diesel'
          ? 'jalan'
          : 'kuning',
    paint: PAINTS[model.paint],
    plate,
    tax: { peninsular: tax('peninsular'), sabah: tax('sabah'), sarawak: tax('sarawak') },
    wears: firstCare({ kind: model.kind, power: engine.power, body: gen.body }, engine, careJobs),
    drawing,
    aspect:
      known[look] ??
      (isBorrowed(drawing)
        ? (known[drawing] ?? 2.8)
        : sizes[drawing].width / sizes[drawing].height),
    // A longer car takes a little more of the dial, and a motorcycle a good deal less.
    width:
      model.kind === 'motorcycle'
        ? 0.54
        : Number((0.7 + Math.min(1800, Math.max(0, length - 3800)) / 16_000).toFixed(3)),
  }
}

/** Every model there is, commonest first, in every shape with every engine. */
export const everyModel: Entry[] = catalogue.models.map((model) => ({
  model,
  rides: model.gens.map((gen) => gen.engines.map((engine) => rideOf(model, gen, engine))),
}))
export const makes = catalogue.makes

/** The ones that are one tap away. `rides` is each as it is first shown. */
export const quick: Entry[] = CHOSEN.map(([id]) => {
  const entry = everyModel.find(({ model }) => model.id === id)
  if (!entry) throw new Error(`Not in the catalogue: ${id}`)
  return entry
})
/** The year the page was built in. A visitor in a new one has the years worked out again. */
export const thisYear = Number(week.date.slice(0, 4))
const near = unpack(pack(quick, catalogue.makes))
export const rides: Ride[] = quick.map(({ model }) =>
  near.ride(model.id, usualYear(near.years(model.id, thisYear)) ?? thisYear),
)

/** Only the jobs something here is reminded of, so the page does not carry the whole list. */
const watched = new Set(
  everyModel.flatMap(({ rides: all }) => all.flat().flatMap((r) => r.wears.map((w) => w.item))),
)
export const jobs: CareJob[] = careJobs.filter(
  // The price of a service is the price of its oil.
  (job) => job.id === 'engine_oil' || watched.has(job.id),
)

/** What the page is built with. The visitor's browser asks for this week's. */
export const builtRates: Rates = {
  week,
  quotaLitres: quotaLitres(reference.budi95.quota, monthOf(weekStart)),
  home: reference.home.flatSen,
  ac: reference.publicCharge.acSen,
  dc: reference.publicCharge.dcSen,
}
