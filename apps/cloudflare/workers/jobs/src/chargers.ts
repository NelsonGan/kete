import { cellOf, cellsAround, distanceKm, type Poi } from '@kete/shared'
import { readJson } from './env.ts'
import { brandOf, socket } from './poi.ts'

interface Station {
  ID: number
  DataProviderID: number
  UsageTypeID: number
  StatusTypeID: number
  OperatorInfo?: { Title: string } | null
  AddressInfo: {
    Title: string
    Latitude: number
    Longitude: number
    AddressLine1?: string
    Town?: string
    CountryID: number
  }
  Connections?: { ConnectionTypeID: number; PowerKW?: number }[]
}

function charger(row: Station): Poi | null {
  // Open data includes non-commercial licences. Only contributors (CC BY 4.0)
  // and ChargeSini (CC0) have been cleared here. See OCM's referencedata.json.
  if (
    ![1, 41].includes(row.DataProviderID) ||
    ![1, 4, 5, 7].includes(row.UsageTypeID) ||
    row.StatusTypeID !== 50
  )
    return null
  const address = row.AddressInfo
  if (
    address?.CountryID !== 137 ||
    !Number.isSafeInteger(row.ID) ||
    !Number.isFinite(address.Latitude) ||
    !Number.isFinite(address.Longitude)
  )
    return null
  const operator = row.DataProviderID === 41 ? 'ChargeSini' : row.OperatorInfo?.Title
  const tags: Poi['tags'] = {}
  if (operator && !operator.includes('Unknown')) tags.operator = operator
  for (const { ConnectionTypeID: id, PowerKW: kw } of row.Connections ?? []) {
    if (id === 25 || id === 1036) socket(tags, 'type2', 'ac', kw)
    if (id === 33) socket(tags, 'ccs2', 'dc', kw)
    if (id === 2) socket(tags, 'chademo', 'dc', kw)
    if (id === 1038 || id === 1039 || id === 1040)
      socket(tags, 'gbt', id === 1040 ? 'dc' : 'ac', kw)
  }
  return {
    id: `o${row.ID}`,
    kind: 'charge',
    name: address.Title || tags.operator || 'EV charger',
    lat: address.Latitude,
    lon: address.Longitude,
    street: address.AddressLine1 || null,
    city: address.Town || null,
    brand: brandOf(undefined, tags.operator, address.Title),
    tags,
  }
}

type Site = Pick<Poi, 'lat' | 'lon' | 'brand'> & { operator?: string }
const network = (site: Site) =>
  brandOf(undefined, site.operator) || site.operator?.trim().toLowerCase() || site.brand

export async function chargers(key: string, db: D1Database) {
  const rows = await readJson<Station[]>(
    'https://api.openchargemap.io/v3/poi/?output=json&countrycode=MY&opendata=true&dataproviderid=1,41&maxresults=10000&compact=false&verbose=false',
    { 'X-API-Key': key },
  )
  const { results } = await db
    .prepare(`SELECT lat,lon,brand,json_extract(tags,'$.operator') AS operator
      FROM place WHERE kind='charge' AND id GLOB '[nwr]*'`)
    .all<Site>()
  const cells = new Map<string, Site[]>()
  function index(site: Site) {
    const cell = cellOf(site.lat, site.lon)
    const group = cells.get(cell) ?? []
    group.push(site)
    cells.set(cell, group)
  }
  for (const site of results) index(site)
  const extra: Poi[] = []
  for (const row of rows) {
    const poi = charger(row)
    if (!poi) continue
    const site = { ...poi, operator: poi.tags.operator }
    const group = network(site)
    if (
      group &&
      cellsAround(site.lat, site.lon).some((cell) =>
        cells
          .get(cell)
          ?.some((other) => network(other) === group && distanceKm(other, site) <= 0.08),
      )
    )
      continue
    index(site)
    extra.push(poi)
  }
  return extra
}
