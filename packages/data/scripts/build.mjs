// Turns the research in ../research into the compact files the app bundles.
//
//   pnpm data:build
//
// The research keeps every source link and note. What ships is only what the
// code reads. Edit the research, run this, and commit both. The catalogue of
// vehicles is built apart, from JPJ's registrations: see catalogue.py.
import { readFileSync, writeFileSync } from 'node:fs'

const read = (name) =>
  JSON.parse(readFileSync(new URL(`../research/${name}.json`, import.meta.url), 'utf8'))
const out = (name) => new URL(`../src/${name}.json`, import.meta.url)
/** Leaves out what is not known, so a gap is a missing key and not a null. */
const known = (row) =>
  Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null && v !== undefined))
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
const { car, motorcycle, ev, islands } = rules.roadTax
const islandRates = (island) => ({
  car: {
    upTo: 1000,
    baseSen: island.car.upTo1000ccSen,
    percent: island.car.above1000ccPercentOf.percent,
  },
  motorcycle: { upTo: 150, percent: island.motorcycle.above150ccPercentOf.percent },
  evPercent: ev.langkawiLabuan.percentOfRate,
})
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
    islands: {
      langkawi: islandRates(islands.langkawiPangkor),
      labuan: islandRates(islands.labuan),
    },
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

/**
 * Makers' own price lists, read off their documents by service-prices/read.py.
 * The same visit comes round many times, so each different bill is kept once.
 */
const official = read('service-prices')
const makes = new Map(
  JSON.parse(readFileSync(out('catalogue'), 'utf8')).makes.map((m) => [m.id, m.name]),
)
/** `1.5S/1.5G/1.5E` is one size of engine. `1.3E/1.5G` does not say which. */
const ccOf = (name) => {
  const sizes = new Set(name.match(/\d\.\d(?=\D|$)/g))
  return sizes.size === 1 ? Math.round(Number([...sizes][0]) * 1000) : undefined
}
const serviceLists = official.lists.map((list) => {
  const parts = new Map()
  const bills = new Map()
  const once = (map, value) => {
    const key = JSON.stringify(value)
    if (!map.has(key)) map.set(key, map.size)
    return map.get(key)
  }
  const visits = list.visits.map((v) => {
    const lines = v.parts.map((p) => once(parts, [p.name, p.job, p.sen || null]))
    const rest = [v.labourSen ?? 0, v.taxSen ?? 0, v.offSen ?? 0]
    while (rest.at(-1) === 0) rest.pop()
    return [v.km, v.months, once(bills, [v.sen, lines, ...rest])]
  })
  const values = (map) => [...map.keys()].map((k) => JSON.parse(k))
  return known({
    make: makes.get(list.make),
    model: list.model,
    name: list.variant ?? '',
    from: list.from,
    to: list.to,
    cc: list.cc ?? ccOf(list.variant ?? ''),
    power: list.power,
    kind: list.kind,
    region: list.region,
    date: list.asOf,
    noTax: list.taxIncluded ? null : true,
    extra: list.extra,
    unsure: list.unsure,
    source: list.source,
    parts: values(parts),
    bills: values(bills),
    visits,
  })
})
const plans = official.plans.map((plan) => known({ ...plan, make: makes.get(plan.make) }))
writeFileSync(
  out('service-prices'),
  `{"checked": "${official.readOn}", "lists": ${lines(serviceLists).trimEnd()}, "plans": ${lines(plans).trimEnd()}}\n`,
)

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
  `${care.length} jobs, ${serviceLists.length} price lists, ${plans.length} plans, ${areas.length} weather areas`,
)
