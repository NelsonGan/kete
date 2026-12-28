import { reference } from '@kete/data'
import type { PriceWeek } from '@kete/shared'
import type { Env } from './env.ts'
import { json } from './http.ts'

/** A little over two years of weekly prices, enough to price an old fill. */
const WEEKS = 120

/** Rates and pump prices. The same for everybody, so it is cached. */
export async function referenceData(env: Env): Promise<Response> {
  const { results } = await env.COMMON.prepare(
    `SELECT date, ron95, ron95_budi, ron97, diesel, diesel_budi, diesel_east
     FROM fuel_price ORDER BY date DESC LIMIT ?1`,
  )
    .bind(WEEKS)
    .all<PriceWeek>()
  return json({ reference, prices: results }, 200, {
    'cache-control': 'public, max-age=900, stale-while-revalidate=86400',
  })
}
