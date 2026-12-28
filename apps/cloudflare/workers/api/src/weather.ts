import { weatherAreas } from '@kete/data'
import { dateOf, distanceKm } from '@kete/shared'
import type { Env } from './env.ts'
import { HttpError, json } from './http.ts'

/**
 * MET Malaysia's seven-day forecast, through data.gov.my, for one question:
 * is it worth washing the car?
 */
export type Rain = 'none' | 'some' | 'storm'
export type When = 'morning' | 'afternoon' | 'night'

export interface WeatherDay {
  date: string
  rain: Rain
  /** The parts of the day it rains in. */
  when: When[]
  min: number
  max: number
}

interface Row {
  date: string
  rain: Rain
  parts: string
  min: number
  max: number
}

/** The week ahead for the nearest district, from the copy the jobs Worker keeps. */
export async function weather(env: Env, cell: string): Promise<Response> {
  const match = /^(-?\d{1,4}):(-?\d{1,5})$/.exec(cell)
  if (!match) throw new HttpError(404, 'not_found')
  const here = { lat: (Number(match[1]) + 0.5) / 20, lon: (Number(match[2]) + 0.5) / 20 }
  const area = weatherAreas.reduce((best, candidate) =>
    distanceKm(here, candidate) < distanceKm(here, best) ? candidate : best,
  )
  // Singapore, southern Thailand and Kalimantan have no MET forecast.
  if (distanceKm(here, area) > 120) return json({ area: null, days: [] })
  const { results } = await env.COMMON.prepare(
    `SELECT date, rain, parts, min, max FROM forecast
     WHERE area = ?1 AND date >= ?2 ORDER BY date LIMIT 7`,
  )
    .bind(area.id, dateOf(Date.now()))
    .all<Row>()
  const days = results.map(
    ({ parts, ...day }): WeatherDay => ({ ...day, when: JSON.parse(parts) as When[] }),
  )
  return json({ area: area.name, days }, 200, {
    // An empty answer is a gap in our copy, and is asked for again soon.
    'cache-control': days.length
      ? 'public, max-age=3600, stale-while-revalidate=21600'
      : 'public, max-age=300',
  })
}
