// Finds where each of MET Malaysia's forecast districts is.
//
// The forecast API names 150-odd districts and gives no coordinates, so each is
// matched by name to its boundary in OpenStreetMap. Run by hand when MET adds a
// district:  node packages/data/scripts/weather-areas.mjs
import { writeFileSync } from 'node:fs'

const met = async (path) => {
  const response = await fetch(`https://api.data.gov.my/weather/forecast/?${path}`)
  if (!response.ok) throw new Error(`forecast answered ${response.status}`)
  return response.json()
}
const overpass = async (query) => {
  const response = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'user-agent': 'weather-area-matcher/1.0' },
    body: new URLSearchParams({ data: query }),
  })
  if (!response.ok) throw new Error(`overpass answered ${response.status}`)
  return response.json()
}

const [forecast, boundaries, towns] = await Promise.all([
  met('contains=Ds@location__location_id&limit=2000'),
  overpass(`[out:json][timeout:50];area["ISO3166-1"="MY"][admin_level=2]->.my;
    relation["boundary"="administrative"]["admin_level"~"^(5|6|7)$"](area.my);out tags center;`),
  overpass(`[out:json][timeout:50];area["ISO3166-1"="MY"][admin_level=2]->.my;
    node["place"~"^(city|town)$"](area.my);out;`),
])

const plain = (name) =>
  name
    .toLowerCase()
    .replace(/\b(daerah|district|bahagian|division|jajahan|wilayah persekutuan)\b/g, '')
    .replace(/[^a-z]/g, '')

const found = new Map()
const add = (name, lat, lon) => {
  if (name && !found.has(plain(name))) found.set(plain(name), { lat, lon })
}
for (const { tags, center } of boundaries.elements) {
  for (const key of ['name', 'name:ms', 'name:en', 'alt_name', 'short_name']) {
    for (const name of (tags[key] ?? '').split(';')) add(name, center.lat, center.lon)
  }
}
for (const { tags, lat, lon } of towns.elements) {
  for (const key of ['name', 'name:ms', 'name:en', 'alt_name']) add(tags[key], lat, lon)
}

const districts = new Map(forecast.map((d) => [d.location.location_id, d.location.location_name]))
const areas = []
const missing = []
for (const [id, name] of [...districts].sort()) {
  const place = found.get(plain(name))
  if (place) {
    areas.push({ id, name, lat: +place.lat.toFixed(3), lon: +place.lon.toFixed(3) })
  } else missing.push(`${id} ${name}`)
}
writeFileSync(
  new URL('../src/weather-areas.json', import.meta.url),
  `[\n${areas.map((a) => `  ${JSON.stringify(a)}`).join(',\n')}\n]\n`,
)
console.log(`${areas.length} of ${districts.size} districts placed`)
if (missing.length) console.log('Not found:', missing.join(', '))
