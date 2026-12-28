import { careJobs, reference } from '@kete/data'
import { catalogue } from '@kete/data/catalogue'
import {
  type Body,
  type CareJob,
  type CatalogueEngine,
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
import aspects from './aspects.json' with { type: 'json' }
import type { Rates, Ride } from './model.ts'
import week from './prices.json' with { type: 'json' }

/**
 * The vehicles to try, commonest first with an electric one and a motorcycle near
 * the front, because the first three are all a phone shows before it is scrolled.
 */
const CHOSEN: [look: string, plate: string][] = [
  ['perodua-myvi-3f', 'VJY 4827'],
  ['proton-e-mas-5-1', 'VQC 5021'],
  ['yamaha-y15zr-1', 'VFK 308'],
  ['proton-saga-3f3', 'JXA 2208'],
  ['perodua-axia-2', 'PQR 619'],
  ['tesla-model-y-2', 'VQK 88'],
  ['honda-ex5-2', 'KEK 7314'],
  ['honda-city-10', 'WC 3046 T'],
  ['toyota-hilux-7', 'QAB 5170'],
  ['byd-atto-3-2', 'VPL 933'],
  ['perodua-bezza-1f', 'AMJ 1502'],
  ['yamaha-lc135-3', 'NDL 451'],
]

/** As `WATCHED` in the app's `src/data/actions.ts`. A test holds the two together. */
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
  return set.map((item) => {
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

export const rides: Ride[] = CHOSEN.map(([look, plate]) => {
  const model = catalogue.models.find((m) => m.gens.some((g) => g.look === look))
  const gen = model?.gens.find((g) => g.look === look)
  const engine = gen?.engines[0]
  if (!model || !gen || !engine) throw new Error(`Not in the catalogue: ${look}`)
  const ev = engine.power === 'ev'
  const [length = 4000] = gen.dims ?? []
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
  const tax = (region: Region) => roadTaxSen(vehicle(region), reference.roadTax) ?? 0
  return {
    look,
    name: model.name,
    make: catalogue.makes.find((m) => m.id === model.make)?.name ?? '',
    engine: engine.label,
    kind: model.kind,
    goes: Number((ev ? summary.kmPerKwh.value : summary.kmPerL.value).toFixed(1)),
    grade: ev ? null : (engine.grade ?? '95'),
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
    aspect: (aspects as Record<string, number>)[look] ?? 2.6,
    // A longer car takes a little more of the dial, and a motorcycle a good deal less.
    width:
      model.kind === 'motorcycle'
        ? 0.54
        : Number((0.7 + Math.max(0, length - 3800) / 16_000).toFixed(3)),
  }
})

/** Only the jobs these vehicles need, so the page does not carry the whole list. */
export const jobs: CareJob[] = careJobs.filter(
  (job) => job.id === 'engine_oil' || rides.some((r) => r.wears.some((w) => w.item === job.id)),
)

/** What the page is built with. The visitor's browser asks for this week's. */
export const builtRates: Rates = {
  week,
  quotaLitres: quotaLitres(reference.budi95.quota, monthOf(startOfDate(week.date))),
  home: reference.home.flatSen,
  ac: reference.publicCharge.acSen,
  dc: reference.publicCharge.dcSen,
}
