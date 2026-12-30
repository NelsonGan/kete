/**
 * Fills an empty account with the made-up vehicles, entries and reminders the store
 * captures show. It does nothing to an account that already has a vehicle.
 *
 *   KETE_EMAIL=... KETE_CODE=... node scripts/capture/seed.mjs [api address]
 *
 * The account and its code are in `.secrets/`, never here. The dates follow the day it
 * is run on, so seed on the day of the captures.
 */
import { newId, validateRow } from '../../../../packages/shared/src/index.ts'

const api = process.argv[2] ?? 'https://api.kete.my'
const { KETE_EMAIL: email, KETE_CODE: otp } = process.env
if (!email || !otp) throw new Error('KETE_EMAIL and KETE_CODE are needed')
// Sen a litre: the subsidised price and the market one.
const P95 = 199
const M95 = 337
const post = async (path, body, token) => {
  const r = await fetch(api + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) })
  const j = await r.json(); if (!r.ok) throw new Error(`${path} ${r.status} ${JSON.stringify(j)}`); return j
}
await post('/api/auth/email-otp/send-verification-otp', { email, type: 'sign-in' })
const { token } = await post('/api/auth/sign-in/email-otp', { email, otp })
const pull = await (await fetch(`${api}/v1/sync`, { headers: { authorization: `Bearer ${token}` } })).json()
if (pull.rows.vehicle.length) { console.log('already has vehicles, nothing done'); process.exit(0) }
const g = pull.garages[0].id, person = pull.rows.person[0]
const DAY = 86_400_000, now = Date.now()
const date = (d) => new Date(now + d * DAY + 8 * 3_600_000).toISOString().slice(0, 10)
// The hour is Malaysian, and so is the day it is counted from.
const ago = (d, h = 10) => Math.min(Date.parse(`${date(-d)}T${String(h).padStart(2, '0')}:20:00+08:00`), now - 60_000)
const ops = []
const put = (table, row) => { const v = validateRow(table, row); if (!v.ok) throw new Error(`${table}.${v.field}`); ops.push({ op: newId(), table, baseRev: 0, put: v.row }) }
ops.push({ op: newId(), table: 'person', baseRev: person.rev, put: { ...person, name: 'Aina', budi: true }, fields: ['name', 'budi'] })
const car = (o) => { const id = newId(); put('vehicle', { id, garage_id: g, ev_plate: false, name: null, face: 'kuning', region: 'peninsular', start_at: ago(100), person_id: person.id, sort: 0, ...o }); return id }
const entry = (vehicle_id, kind, at, odo_km, amount_sen, detail, place = null, brand = null) =>
  put('entry', { id: newId(), garage_id: g, vehicle_id, kind, at, odo_km, odo_source: odo_km ? 'typed' : null, amount_sen, place_name: place, place_brand: brand, person_id: person.id, media: [], detail })
const fuel = (v, d, km, l, place, brand) => entry(v, 'fuel', ago(d, 8), km, Math.round(l * P95), { litres_ml: Math.round(l * 1000), grade: '95', budi_ml: Math.round(l * 1000), price_sen: P95, market_sen: M95, full: true }, place, brand)
// A year of full tanks, because the store shows the logbook's last twelve fills and a year of spending. The use gets a
// little better, so the last month is the best one.
const AIM = [12.5, 12.9, 12.3, 12.7, 13.1, 12.8, 12.6, 13.2, 13, 13.4, 13.5, 13.9]
const fills = Array.from({ length: 39 }, (_, i) => 6 + Math.round((38 - i) * 9.4))
const leg = (i) => 372 + ((i * 37) % 60)
// 42,186 km at the last fill, whatever the year before it adds up to.
let km = 42186 - fills.reduce((sum, _, i) => sum + leg(i), 0)
const myvi = car({ kind: 'car', power: 'petrol', plate: 'KET 1234', make: 'Perodua', model: 'Myvi', year: 2023, catalogue_id: 'perodua-myvi', body: 'hatch', cc: 1496, tank_ml: 36000, grade: '95', look: 'perodua-myvi-3f', paint: '#C8202A', saloon: true, start_km: km, daily_km: 38, start_at: ago(372), road_tax_until: date(12), insurance_until: date(12), insurer: 'Etiqa', ncd_percent: 38.33 })
fills.forEach((d, i) => { km += leg(i); const month = 11 - Math.min(11, Math.floor(d / 30.5)); fuel(myvi, d, km, leg(i) / (AIM[month] + ((i % 3) - 1) * 0.3), ['Petronas Bangsar', 'Shell Jalan Tun Razak', 'Petronas Damansara'][i % 3], ['Petronas', 'Shell', 'Petronas'][i % 3]) })
entry(myvi, 'care', ago(70, 11), 39300, 18500, { items: [{ id: 'engine_oil', cost_sen: 13500 }, { id: 'oil_filter', cost_sen: 2000 }], by: 'workshop', labour_sen: 3000, service_km: 40000 }, 'Perodua Service Centre Glenmarie')
entry(myvi, 'wash', ago(11, 17), null, 1500, { type: 'snow', by: 'someone', extras: [] }, 'Snow Wash TTDI')
entry(myvi, 'wash', ago(38, 17), null, 1500, { type: 'snow', by: 'someone', extras: [] }, 'Snow Wash TTDI')
entry(myvi, 'toll', ago(9, 9), null, 880, { from: 'Sungai Besi', to: 'Seremban', highway: 'PLUS' })
entry(myvi, 'parking', ago(4, 13), null, 600, { minutes: 180 }, 'Mid Valley Megamall')
entry(myvi, 'toll', ago(3, 9), null, 230, { highway: 'LDP' })
const ev = car({ kind: 'car', power: 'ev', plate: 'EVK 88', ev_plate: true, make: 'BYD', model: 'Atto 3', year: 2025, catalogue_id: 'byd-atto-3', body: 'suv', motor_kw: 150, battery_wh: 60500, look: 'byd-atto-3-1', paint: '#2459C4', face: 'laut', saloon: false, start_km: 9100, daily_km: 45, charges_at: 'home', road_tax_until: date(190), insurance_until: date(190), sort: 1 })
let ek = 9100
;[60, 52, 45, 37, 30, 22, 15, 8, 2].forEach((d, i) => { ek += 290 + ((i * 23) % 40); const dc = i % 4 === 3; const wh = dc ? 36000 : 43000 + ((i * 1300) % 5000); const rate = dc ? 130 : 45; entry(ev, 'charge', ago(d, dc ? 14 : 23), ek, Math.round((wh / 1000) * rate), { energy_wh: wh, place: dc ? 'dc' : 'home', price_sen: rate, soc_from: 20, soc_to: 85, minutes: dc ? 38 : 400 }, dc ? 'Gentari R&R Rawang' : null, dc ? 'Gentari' : null) })
const moto = car({ kind: 'motorcycle', power: 'petrol', plate: 'KTE 150', make: 'Yamaha', model: 'Y15ZR', year: 2022, catalogue_id: 'yamaha-y15zr', body: 'kapcai', cc: 150, tank_ml: 4200, grade: '95', look: 'yamaha-y15zr-1', paint: '#2459C4', face: 'malam', start_km: 21400, daily_km: 28, road_tax_until: date(75), insurance_until: date(75), sort: 2 })
let mk = 21400
  ;[35, 30, 25, 20, 15, 10, 5].forEach((d, i) => { mk += 138 + ((i * 11) % 20); fuel(moto, d, mk, 3.1 + ((i * 0.2) % 0.6), 'Petron Cheras', 'Petron') })
  entry(moto, 'care', ago(20, 12), 21900, 4500, { items: [{ id: 'engine_oil', cost_sen: 4500 }], by: 'workshop' }, 'Kedai Motor Cheras')

for (const [vehicle_id, item, every_km, every_months, last_km, d] of [
  [myvi, 'engine_oil', 5000, 6, 39300, 70], [myvi, 'tyre_rotation', 10000, 12, 34500, 210], [myvi, 'air_filter', 40000, 24, 20000, 500],
  [myvi, 'brake_fluid', 40000, 24, 20000, 500], [myvi, 'battery', null, 24, null, 420], [myvi, 'tyres', 50000, 60, 0, 1000],
  [ev, 'cabin_filter', 20000, 12, 0, 330], [ev, 'tyre_rotation', 10000, 12, 5000, 160], [ev, 'brake_fluid', 40000, 24, 0, 330],
  [moto, 'engine_oil', 3000, 6, 21900, 20], [moto, 'chain_lube', 500, 1, 22100, 12],
])
  put('reminder', { id: newId(), garage_id: g, vehicle_id, item, every_km, every_months, last_km, last_on: date(-d), enabled: true })
for (let i = 0; i < ops.length; i += 90) {
  const { results } = await post('/v1/mutate', { ops: ops.slice(i, i + 90) }, token)
  const bad = results.filter((r) => !r.ok); console.log(`${results.length} sent, ${bad.length} refused`, JSON.stringify(bad.slice(0, 3)))
  if (bad.length) process.exitCode = 1
}
