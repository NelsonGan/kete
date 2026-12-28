import { careJobs, reference } from '@kete/data'
import { catalogue } from '@kete/data/catalogue'
import {
  type Body,
  type CareJob,
  type CatalogueEngine,
  type CatalogueModel,
  genIn,
  monthOf,
  PAINTS,
  quotaLitres,
  type Region,
  roadTaxSen,
  startOfDate,
  summarise,
  type Vehicle,
  type VehicleKind,
} from '@kete/shared'
import sizes from '../../mobile/assets/vehicles/sizes.json' with { type: 'json' }
import aspects from './aspects.json' with { type: 'json' }
import type { Rates, Ride, Shape } from './model.ts'
import week from './prices.json' with { type: 'json' }

/** One tap away, commonest first with an electric one and a motorcycle near the front. */
const CHOSEN: [look: string, plate: string][] = [
  ['perodua-myvi-3f', 'VJY 4827'],
  ['proton-e-mas-5-1', 'VQC 5021'],
  ['yamaha-y15zr-1', 'VFK 308'],
  ['proton-saga-3f3', 'JXA 2208'],
  ['perodua-axia-2', 'PQR 619'],
  ['honda-ex5-2', 'KEK 7314'],
]
/** What a vehicle picked from the whole list wears until its owner types theirs. */
const PLATE = 'VJY 4827'

/** As `DRAWING` in the app's `src/ui/VehicleArt.tsx`: the shape for a model not drawn yet. */
export const DRAWING: Record<Body, Shape> = {
  hatch: 'hatch',
  wagon: 'hatch',
  sedan: 'sedan',
  coupe: 'sedan',
  suv: 'suv',
  mpv: 'mpv',
  van: 'mpv',
  pickup: 'pickup',
  crossover: 'crossover',
  kapcai: 'kapcai',
  scooter: 'scooter',
  sport: 'sport',
  naked: 'sport',
  adventure: 'sport',
  cruiser: 'sport',
}

/** As `WATCHED` in the app's `src/data/actions.ts`. Tests hold both to the app's. */
export const WATCHED = {
  car: ['service', 'tyres', 'battery', 'brake_fluid', 'cabin_filter'],
  ev: ['tyre_rotation', 'tyres', 'cabin_filter', 'brake_fluid', 'battery'],
  chain: ['chain_lube', 'engine_oil', 'brake_pads_front', 'tyre_rear', 'battery'],
  scooter: ['engine_oil', 'gear_oil', 'cvt_belt', 'brake_pads_front', 'tyre_rear', 'battery'],
}

function wearsOf(kind: VehicleKind, body: Body, engine: CatalogueEngine): Ride['wears'] {
  const set =
    kind === 'motorcycle'
      ? body === 'scooter' && engine.drive !== 'chain'
        ? WATCHED.scooter
        : WATCHED.chain
      : engine.power === 'ev'
        ? WATCHED.ev
        : WATCHED.car
  // An electric motor has no engine oil to change, whatever else its owner is reminded of.
  const burns = engine.power !== 'ev'
  return set
    .filter((item) => burns || item !== 'engine_oil')
    .map((item) => {
      const usual = careJobs.find((j) => j.id === item)?.[kind]
      if (item === 'service')
        return {
          item,
          every_km: engine.serviceKm ?? 10_000,
          every_months: engine.serviceMonths ?? 6,
        }
      if (item === 'engine_oil' && kind === 'motorcycle')
        return { item, every_km: Math.min(engine.oilKm ?? 3_000, 3_000), every_months: 6 }
      return { item, every_km: usual?.km ?? null, every_months: usual?.months ?? null }
    })
}

/**
 * A model as it is sold now, or was last: its newest shape with the engine most of
 * them have. As the app sets one up before anything about it is changed.
 */
export function rideOf(model: CatalogueModel, plate = PLATE): Ride {
  const gen = genIn(model, 2100)
  const engine = gen.engines[0] as CatalogueEngine
  const { look } = gen
  const ev = engine.power === 'ev'
  const [length = 4000] = gen.dims ?? []
  const drawing = DRAWING[gen.body]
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
    now: startOfDate(week.date),
    claimed: { kmPerL: engine.kmPerL, rangeKm: engine.range },
  })
  const economy = ev ? summary.kmPerKwh : summary.kmPerL
  const tax = (region: Region) => roadTaxSen(vehicle(region), reference.roadTax)
  return {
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
    wears: wearsOf(model.kind, gen.body, engine),
    drawing,
    aspect:
      (aspects as Record<string, number>)[look] ?? sizes[drawing].width / sizes[drawing].height,
    // A longer car takes a little more of the dial, and a motorcycle a good deal less.
    width:
      model.kind === 'motorcycle'
        ? 0.54
        : Number((0.7 + Math.min(1800, Math.max(0, length - 3800)) / 16_000).toFixed(3)),
  }
}

export const rides: Ride[] = CHOSEN.map(([look, plate]) => {
  const model = catalogue.models.find((m) => genIn(m, 2100).look === look)
  if (!model) throw new Error(`Not in the catalogue: ${look}`)
  return rideOf(model, plate)
})

/** Every model there is, commonest first, for the picker. */
export const everyModel = (): { model: CatalogueModel; ride: Ride }[] =>
  catalogue.models.map((model) => ({ model, ride: rideOf(model) }))
export const makes = catalogue.makes

/** Only the jobs that are watched, so the page does not carry the whole list. */
export const jobs: CareJob[] = careJobs.filter(
  (job) => job.id === 'engine_oil' || Object.values(WATCHED).flat().includes(job.id),
)

/** What the page is built with. The visitor's browser asks for this week's. */
export const builtRates: Rates = {
  week,
  quotaLitres: quotaLitres(reference.budi95.quota, monthOf(startOfDate(week.date))),
  home: reference.home.flatSen,
  ac: reference.publicCharge.acSen,
  dc: reference.publicCharge.dcSen,
}
