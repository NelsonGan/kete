import { cellsAround, POI_KINDS, type Poi, type PoiKind } from '@kete/shared'
import type { Env } from './env.ts'
import { HttpError, json } from './http.ts'

/**
 * What is nearby, by the square kilometre rather than by the person.
 *
 * The phone asks for the square it is in, about 5.5 km a side, and does the
 * distances itself. So this server never learns where anybody is more closely
 * than that, and everyone in a square shares one cached answer.
 */
const CELL = /^(-?\d{1,4}):(-?\d{1,5})$/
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
  const match = CELL.exec(cell)
  if (!match || !(POI_KINDS as readonly string[]).includes(kind)) {
    throw new HttpError(404, 'not_found')
  }
  const lat = (Number(match[1]) + 0.5) / 20
  const lon = (Number(match[2]) + 0.5) / 20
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

/** By name, street or town, for somebody planning ahead or without location. */
export async function searchPlaces(
  env: Env,
  query: string,
  kind: string | null,
): Promise<Response> {
  const text = query.trim().slice(0, 60)
  if (text.length < 2) return json({ places: [] })
  const like = `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
  const only = kind && (POI_KINDS as readonly string[]).includes(kind) ? kind : null
  const { results } = await env.COMMON.prepare(
    `SELECT ${COLUMNS} FROM place
     WHERE (name LIKE ?1 ESCAPE '\\' OR street LIKE ?1 ESCAPE '\\' OR city LIKE ?1 ESCAPE '\\')
       AND (?2 IS NULL OR kind = ?2)
     ORDER BY name LIKE ?3 ESCAPE '\\' DESC, name LIMIT 40`,
  )
    .bind(like, only, `${like.slice(1)}`)
    .all<PlaceRow>()
  return json({ places: results.map(toPoi) }, 200, CACHE)
}
