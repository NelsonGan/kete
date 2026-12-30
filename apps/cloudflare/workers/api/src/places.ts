import { cellCentre, cellsAround, POI_KINDS, type Poi, type PoiKind } from '@kete/shared'
import type { Env } from './env.ts'
import { HttpError, json } from './http.ts'

/**
 * What is nearby, by the square kilometre rather than by the person.
 *
 * The phone asks for the square it is in, about 5.5 km a side, and does the
 * distances itself. So this server never learns where anybody is more closely
 * than that, and everyone in a square shares one cached answer.
 */

/** Kampung roads can be far from anything, so the search widens until it finds some. */
const REACHES = [1, 3, 8]
const ENOUGH = 6

interface PlaceRow {
  id: string
  kind: PoiKind
  brand: string | null
  name: string
  lat: number
  lon: number
  street: string | null
  city: string | null
  tags: string
}

const toPoi = (row: PlaceRow): Poi => ({ ...row, tags: JSON.parse(row.tags) as Poi['tags'] })
const COLUMNS = 'id, kind, brand, name, lat, lon, street, city, tags'
const CACHE = { 'cache-control': 'public, max-age=43200, stale-while-revalidate=604800' }

export async function nearby(env: Env, kind: string, cell: string): Promise<Response> {
  const centre = cellCentre(cell)
  if (!centre || !(POI_KINDS as readonly string[]).includes(kind)) {
    throw new HttpError(404, 'not_found')
  }
  const { lat, lon } = centre
  // Nothing is kept outside the country, and asking would search three times over.
  if (lat < 0 || lat > 8.5 || lon < 98.5 || lon > 120.5) {
    return json({ places: [], reach: REACHES[0] }, 200, CACHE)
  }
  let rows: PlaceRow[] = []
  let reach = REACHES[0] as number
  for (reach of REACHES) {
    // Whole numbers built here, so they can go in the text: D1 takes at most a
    // hundred bound values and the widest search needs three hundred.
    const cells = cellsAround(lat, lon, reach)
      .map((c) => `'${c}'`)
      .join(',')
    const { results } = await env.COMMON.prepare(
      `SELECT ${COLUMNS} FROM place WHERE kind = ?1 AND cell IN (${cells}) LIMIT 400`,
    )
      .bind(kind)
      .all<PlaceRow>()
    rows = results
    if (rows.length >= ENOUGH) break
  }
  return json({ places: rows.map(toPoi), reach }, 200, CACHE)
}

/** More words than anybody needs to name a place, and each one is another comparison. */
const MOST_WORDS = 6

/**
 * By name, brand, street or town, for somebody planning ahead or without location.
 * Each word can be in any of them: in "petronas ipoh" one is a brand and one a town.
 */
export async function searchPlaces(
  env: Env,
  query: string,
  kind: string | null,
): Promise<Response> {
  const text = query.trim().slice(0, 60).toLowerCase()
  if (text.length < 2) return json({ places: [] })
  const words = text.split(/\s+/).slice(0, MOST_WORDS)
  // Not LIKE: D1 refuses a pattern over 50 bytes, which is 16 Chinese characters.
  const every = words.map((_, i) => `instr(words, ?${i + 3}) > 0`).join(' AND ')
  const only = kind && (POI_KINDS as readonly string[]).includes(kind) ? kind : null
  const { results } = await env.COMMON.prepare(
    `SELECT ${COLUMNS} FROM (
       SELECT *, lower(name || ' ' || COALESCE(brand, '') || ' ' || COALESCE(street, '')
         || ' ' || COALESCE(city, '')) AS words
       FROM place WHERE ?1 IS NULL OR kind = ?1
     )
     WHERE ${every} ORDER BY instr(lower(name), ?2) = 1 DESC, name LIMIT 40`,
  )
    .bind(only, text, ...words)
    .all<PlaceRow>()
  return json({ places: results.map(toPoi) }, 200, CACHE)
}
