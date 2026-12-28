// Turns the research in ../research into the compact files the app bundles.
//
//   pnpm data:build
//
// The research keeps every source link and note. What ships is only what the
// code reads. Edit the research, run this, and commit both.
import { readFileSync, writeFileSync } from 'node:fs'

const read = (name) =>
  JSON.parse(readFileSync(new URL(`../research/${name}.json`, import.meta.url), 'utf8'))
const out = (name) => new URL(`../src/${name}.json`, import.meta.url)
const lines = (list) => `[\n${list.map((x) => `  ${JSON.stringify(x)}`).join(',\n')}\n]\n`

const rules = read('rules')

// --- Rates -------------------------------------------------------------------

const bands = (list) =>
  list.map((b) => ({
    upTo: b.upTo,
    baseSen: b.baseSen,
    perUnitSen: b.perUnitSen,
    over: b.over ?? 0,
  }))
const { car, motorcycle, ev } = rules.roadTax
const tables = (side) => ({ saloon: bands(side.saloon), nonSaloon: bands(side.nonSaloon) })
const quota = (field) =>
  rules.budi95.history.flatMap((h) => (h[field] ? [{ from: h.from, litres: h[field] }] : []))

const tou = rules.tnb.timeOfUse
const fixed = rules.tnb.general.capacity + rules.tnb.general.network
const round = (n) => Math.round(n * 100) / 100

const reference = {
  version: rules.budi95.asOf,
  budi95: {
    quota: quota('ordinaryLitres'),
    eHailing: rules.budi95.eHailing.tiers.map((t) => t.totalLitres),
    dieselPickup: rules.budiDiesel.pickupAndJeepMaxLitres,
    maxFillSen: rules.budi95.maxPerTransactionSen,
  },
  ncd: {
    car: rules.insurance.ncd.privateCar.map((s) => s.percent),
    motorcycle: rules.insurance.ncd.motorcycle.map((s) => s.percent),
  },
  roadTax: {
    car: { peninsular: tables(car.peninsular), eastMalaysia: tables(car.eastMalaysia) },
    motorcycle: {
      peninsular: bands(motorcycle.peninsular),
      eastMalaysia: bands(motorcycle.eastMalaysia),
    },
    // JPJ prints a base rate for electric motorcycles and then takes half off
    // above 7.5 kW. What people pay is the second figure.
    ev: { car: bands(ev.car.bands), motorcycle: bands(ev.motorcycle.payableBands) },
  },
  renewEarlyMonths: rules.roadTaxRenewal.earliestBeforeExpiryMonths,
  home: {
    peakSen: round(tou.peak.energyUpTo1500kWh + fixed),
    offPeakSen: round(tou.offPeak.energyUpTo1500kWh + fixed),
    peakFrom: Number.parseInt(tou.peak.start, 10),
    peakTo: Number.parseInt(tou.peak.end, 10),
    flatSen: rules.tnb.general.totalUpTo1500kWh,
  },
  publicCharge: { acSen: 100, dcSen: 150 },
  loan: {
    maxYears: rules.hirePurchase.maxTenureYears,
    minDepositPercent: rules.hirePurchase.minDownPaymentPercent,
    flatEndsOn: rules.hirePurchase.law.transitionUntil,
    typicalNew: 4.3,
    typicalUsed: 5.6,
  },
  links: {
    roadTax: rules.links.mySikap,
    myJpjIos: rules.links.myJpjIos,
    myJpjAndroid: rules.links.myJpjAndroid,
    budi: rules.links.budiMadani,
    ncd: rules.links.ncdCheck,
  },
}
writeFileSync(out('reference'), `${JSON.stringify(reference, null, 2)}\n`)

// --- Vehicles ----------------------------------------------------------------

/** Leaves out what is not known, so a gap is a missing key and not a null. */
const known = (row) =>
  Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null && v !== undefined))
const times = (value, by) => (value == null ? null : Math.round(value * by))

const listed = read('cars')
const listedIds = new Set(listed.map((c) => c.id))
/** Rarer cars, built the same way. The main list wins where they overlap. */
const rarer = read('cars-extended')
  .filter((c) => !listedIds.has(c.id))
  .map((c) => ({ ...c, popularity: Math.min(c.popularity ?? 1, 2) }))
const cars = [...listed, ...rarer].map((c) =>
  known({
    id: c.id,
    kind: 'car',
    make: c.make,
    model: c.model,
    label: c.label,
    from: c.yearFrom,
    to: c.yearTo,
    power: c.power,
    body: c.power === 'ev' && c.body === 'suv' ? 'crossover' : c.body,
    cc: c.cc,
    kw: c.motorKw,
    tank: times(c.tankL, 1000),
    battery: times(c.batteryKwh, 1000),
    range: c.rangeKm,
    ac: c.acKw,
    dc: c.dcKw,
    grade: c.power === 'ev' ? null : c.grade,
    kmPerL: c.kmPerL,
    saloon: c.roadTaxClass === 'saloon',
    serviceKm: c.serviceKm,
    serviceMonths: c.serviceMonths,
    seen: c.popularity,
  }),
)
const motorcycles = read('motorcycles').map((m) =>
  known({
    id: m.id,
    kind: 'motorcycle',
    make: m.make,
    model: m.model,
    label: m.label,
    from: m.yearFrom,
    to: m.yearTo,
    power: m.power,
    body: m.body,
    cc: m.cc,
    kw: m.motorKw,
    tank: times(m.tankL, 1000),
    battery: times(m.batteryKwh, 1000),
    range: m.rangeKm,
    grade: m.power === 'ev' ? null : m.grade,
    kmPerL: m.kmPerL,
    oilKm: m.oilKm,
    drive: m.drive,
    seen: m.popularity,
  }),
)
const vehicles = [...cars, ...motorcycles].sort(
  (a, b) => b.seen - a.seen || a.make.localeCompare(b.make) || (b.from ?? 0) - (a.from ?? 0),
)
const ids = new Set(vehicles.map((v) => v.id))
if (ids.size !== vehicles.length) throw new Error('two vehicles share an id')
writeFileSync(out('vehicles'), lines(vehicles))

// --- Care --------------------------------------------------------------------

/** The app's jobs, and the research items each is made of. The first sets the interval. */
const JOBS = {
  engine_oil: ['engine_oil'],
  oil_filter: ['oil_filter'],
  air_filter: ['air_filter'],
  cabin_filter: ['cabin_filter'],
  spark_plugs: ['spark_plugs'],
  brake_fluid: ['brake_fluid'],
  coolant: ['coolant'],
  transmission: ['transmission_at', 'transmission_cvt', 'transmission_manual'],
  tyres: ['tyres'],
  tyre_rotation: ['tyre_rotation'],
  alignment: ['wheel_alignment', 'wheel_balancing'],
  brake_pads: ['brake_pads_front', 'brake_pads_rear'],
  brake_pads_front: ['brake_pads_front'],
  brake_pads_rear: ['brake_pads_rear'],
  battery: ['battery_12v'],
  wipers: ['wiper_blades'],
  aircon: ['aircon_service'],
  timing_belt: ['timing_belt'],
  drive_belt: ['drive_belt'],
  fuel_filter: ['fuel_filter'],
  hybrid_filter: ['hybrid_battery_filter'],
  ev_coolant: ['ev_coolant'],
  gear_oil: ['gear_oil'],
  ev_gear_oil: ['ev_reduction_gear_oil'],
  chain_lube: ['chain_lube', 'chain_adjust'],
  chain_set: ['chain_sprocket'],
  cvt_belt: ['cvt_belt', 'cvt_rollers'],
  tyre_front: ['tyre_front'],
  tyre_rear: ['tyre_rear'],
  valves: ['valve_clearance'],
}
/** A car's brakes are one job and a motorcycle's are two, so each only goes on one. */
const ONLY = { brake_pads: 'car', brake_pads_front: 'motorcycle', brake_pads_rear: 'motorcycle' }

const service = read('service')
const items = new Map(service.items.map((i) => [i.id, i]))
const care = Object.entries(JOBS).flatMap(([id, sources]) => {
  const parts = sources.map((s) => items.get(s))
  if (parts.some((p) => !p)) throw new Error(`no research for ${id}`)
  const [main] = parts
  const powers = main.applies.filter((a) => a !== 'motorcycle').map((a) => a.replace('_car', ''))
  const price = (low, high) => (low == null || high == null ? undefined : [low, high])
  const spread = (pick) => {
    const all = parts.map(pick).filter(Boolean)
    return all.length
      ? [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))]
      : undefined
  }
  const forCar = powers.length && ONLY[id] !== 'motorcycle'
  const forMoto = main.applies.includes('motorcycle') && ONLY[id] !== 'car'
  const moto = main.perType?.motorcycle
  const motoPrice = main.perTypePrice?.motorcycle
  return [
    known({
      id,
      car: forCar
        ? known({
            powers: powers.includes('hybrid') ? [...powers, 'phev'] : powers,
            km: main.km,
            months: main.months,
            price: spread((p) => price(p.priceLowSen, p.priceHighSen)),
          })
        : null,
      motorcycle: forMoto
        ? known({
            km: moto ? moto.km : main.km,
            months: moto ? moto.months : main.months,
            price: motoPrice
              ? price(motoPrice.priceLowSen, motoPrice.priceHighSen)
              : powers.length
                ? undefined
                : price(main.priceLowSen, main.priceHighSen),
          })
        : null,
    }),
  ]
})
writeFileSync(out('care'), lines(care))

/** Makers' published prices per visit, so a driver knows what a fair bill is. */
const jobOf = new Map(Object.entries(JOBS).flatMap(([id, s]) => s.map((source) => [source, id])))
const servicePrices = service.schedules
  .filter((s) => s.milestones?.some((m) => m.listPriceSen))
  .map((s) =>
    known({
      make: s.for.make,
      model: s.for.model,
      from: s.for.yearFrom,
      everyKm: s.everyKm,
      date: s.priceDate,
      visits: s.milestones
        .filter((m) => m.listPriceSen)
        .map((m) =>
          known({
            km: m.km,
            sen: m.listPriceSen,
            items: m.items ? [...new Set(m.items.map((i) => jobOf.get(i)).filter(Boolean))] : null,
          }),
        ),
    }),
  )
writeFileSync(out('service-prices'), lines(servicePrices))

// --- Highways ----------------------------------------------------------------

const highways = read('highways')
/** The coast road was left out of the research. Distances measured with OSRM. */
const COAST = [
  ['kuantan', 'kemaman', 58.1],
  ['kemaman', 'dungun', 70.5],
  ['dungun', 'kuala-terengganu', 77.2],
].map(([from, to, km]) => ({
  from,
  to,
  highway: 'FT3',
  highwayName: 'Kuantan to Kuala Terengganu coast road',
  km,
  tollSen: 0,
}))
writeFileSync(
  out('highways'),
  `{\n${[
    ['places', highways.places.map((p) => known(p))],
    ['nodes', highways.nodes],
    [
      'edges',
      [...highways.edges, ...COAST].map((e) =>
        known({
          from: e.from,
          to: e.to,
          highway: e.highway,
          highwayName: e.highwayName,
          km: e.km,
          tollSen: e.tollSen,
          oneWay: e.oneWay || null,
        }),
      ),
    ],
    [
      'stops',
      highways.stops.map((s) => known({ ...s, petrol: s.petrol?.length ? s.petrol : null })),
    ],
  ]
    .map(([key, list]) => `"${key}": ${lines(list).trimEnd()}`)
    .join(',\n')}\n}\n`,
)
writeFileSync(
  out('city-tolls'),
  lines(
    highways.cityTolls
      .map((t) => ({
        id: t.id,
        name: t.name,
        highway: t.highway,
        sen: t.fareSen,
        lat: t.lat,
        lon: t.lon,
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  ),
)

// --- Weather areas the matcher could not find by name -------------------------

const areas = JSON.parse(readFileSync(out('weather-areas'), 'utf8'))
for (const area of [
  { id: 'Ds002', name: 'Perlis', lat: 6.497, lon: 100.25 },
  { id: 'Ds038', name: 'Cameron Highlands', lat: 4.471, lon: 101.377 },
  { id: 'Ds570', name: 'Labuk & Sugut', lat: 5.894, lon: 117.555 },
  { id: 'Ds578', name: 'Labuan', lat: 5.31, lon: 115.227 },
]) {
  if (!areas.some((a) => a.id === area.id)) areas.push(area)
}
writeFileSync(out('weather-areas'), lines(areas.sort((a, b) => a.id.localeCompare(b.id))))

console.log(
  `${cars.length} cars, ${motorcycles.length} motorcycles, ${care.length} jobs, ${servicePrices.length} price lists, ${areas.length} weather areas`,
)
