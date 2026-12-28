import type { Poi, PoiKind } from '@kete/shared'
import type { Element } from './overpass.ts'

const labels: Record<PoiKind, string> = {
  fuel: 'Petrol station',
  charge: 'EV charger',
  wash: 'Car wash',
  workshop: 'Workshop',
  tyres: 'Tyre shop',
}
const brands: [RegExp, string][] = [
  [/\bpetro\s*nas\b/i, 'petronas'],
  [/\bshell\b/i, 'shell'],
  [/\bpetron\b/i, 'petron'],
  [/\b(?:bhp(?:etrol)?|bh\s*petrol|bhp\s+etrol)\b/i, 'bhp'],
  [/\bcaltex\b/i, 'caltex'],
  [/\bfive\b(?! guys)/i, 'five'],
  [/\bburaq\s*oil\b/i, 'buraqoil'],
  [/\bgentari\b/i, 'gentari'],
  [/\bcharg(?:e)?\s*ev\b|\byinson greentech\b/i, 'chargev'],
  [/\bjom\s*charge\b/i, 'jomcharge'],
  [/\b(tnb|tenaga nasional)\b/i, 'tnb'],
  [/\bdc\s*handal\b/i, 'dchandal'],
  [/\bcharge\s*sini\b/i, 'chargesini'],
  [/\btesla\b/i, 'tesla'],
  [/\bsonic\s*boom\b/i, 'sonicboom'],
  [/\bpark\s*easy\b/i, 'parkeasy'],
  [/\bev\s*lution\b/i, 'evlution'],
  [/\bev\s*guru\b/i, 'evguru'],
]

export function brandOf(brand?: string, operator?: string, name?: string) {
  for (const value of [brand, operator, name]) {
    if (!value) continue
    const match = brands.find(([pattern]) => pattern.test(value))
    if (match) return match[1]
  }
  return brand?.toLowerCase().replace(/[^a-z0-9]/g, '') || null
}

type Tags = Poi['tags']
type Socket = 'type2' | 'ccs2' | 'chademo' | 'gbt'
export function socket(tags: Tags, type: Socket, current: 'ac' | 'dc' | undefined, kw?: number) {
  tags.sockets ??= []
  const sockets = tags.sockets
  if (!sockets.includes(type)) sockets.push(type)
  if (current && kw && kw > 0 && Number.isFinite(kw))
    tags[current] = Math.max(tags[current] ?? 0, kw)
}

const connectors: Record<string, [Socket, ('ac' | 'dc')?]> = {
  type2: ['type2', 'ac'],
  type2_cable: ['type2', 'ac'],
  type2_combo: ['ccs2', 'dc'],
  ccs2: ['ccs2', 'dc'],
  chademo: ['chademo', 'dc'],
  gbt: ['gbt'],
  gbt_ac: ['gbt', 'ac'],
  gbt_dc: ['gbt', 'dc'],
  gb_t_ac: ['gbt', 'ac'],
  gb_t_dc: ['gbt', 'dc'],
}

function amenities(t: Element['tags'], kind: PoiKind) {
  const tags: Tags = {}
  if (t.opening_hours === '24/7') tags.open24 = true
  if (t.opening_hours) tags.hours = t.opening_hours
  if (t.compressed_air === 'yes') tags.air = true
  if (t.toilets === 'yes') tags.toilet = true
  if (t.atm === 'yes') tags.atm = true
  if (
    t.shop === 'convenience' ||
    (kind === 'fuel' && ['yes', 'kiosk', 'fuel'].includes(t.shop ?? '')) ||
    t['fuel:shop'] === 'yes'
  )
    tags.shop = true
  if (
    t.prayer_room === 'yes' ||
    t.place_of_worship === 'yes' ||
    t.amenity === 'place_of_worship' ||
    t.surau === 'yes'
  )
    tags.surau = true
  if (t.car_wash === 'yes' || (kind !== 'wash' && t.amenity === 'car_wash')) tags.wash = true
  if (t.cafe === 'yes') tags.cafe = true
  if (t.charging_station === 'yes' || t['fuel:electricity'] === 'yes') tags.ev = true
  if ([t.shop, t.amenity, t.craft].includes('motorcycle_repair')) tags.moto = true
  if (t.operator) tags.operator = t.operator
  const phone = t.phone || t['contact:phone']
  if (phone) tags.phone = phone
  for (const [key, [type, current]] of Object.entries(connectors)) {
    const count = t[`socket:${key}`]
    const output = t[`socket:${key}:output`]
    if (count === 'no' || count === '0' || (!output && count !== 'yes' && !(Number(count) > 0)))
      continue
    socket(tags, type, current)
    for (const part of output?.split(';') ?? []) {
      const match = /^\s*(\d+(?:\.\d+)?)\s*(kw|w)?\s*$/i.exec(part)
      if (match)
        socket(tags, type, current, Number(match[1]) / (match[2]?.toLowerCase() === 'w' ? 1000 : 1))
    }
  }
  if (/type\s*2/i.test(t.socket ?? '')) socket(tags, 'type2', 'ac')
  return tags
}

export function toPoi(kind: PoiKind, element: Element): Poi | null {
  const { lat, lon } = element.center ?? element
  const t = element.tags
  // One OSM id has one row. Keep a repair shop's wash as an amenity.
  if (kind === 'wash' && (t?.shop === 'car_repair' || t?.shop === 'motorcycle_repair')) return null
  if (
    !t ||
    !Number.isSafeInteger(element.id) ||
    lat === undefined ||
    lon === undefined ||
    !(lat >= 0.6 && lat <= 7.6 && lon >= 99 && lon <= 120)
  )
    return null
  return {
    kind,
    id: `${element.type[0]}${element.id}`,
    lat,
    lon,
    brand: brandOf(t.brand, t.operator, t.name),
    name: t.name || t.brand || t.operator || labels[kind],
    street: t['addr:street'] || null,
    city: t['addr:city'] || t['addr:town'] || null,
    tags: amenities(t, kind),
  }
}
