import { weatherAreas } from '@kete/data'
import { distanceKm } from '@kete/shared'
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

interface MetDay {
  date: string
  morning_forecast: string
  afternoon_forecast: string
  night_forecast: string
  min_temp: number
  max_temp: number
}

/** MET writes a small set of phrases in Malay, in two spellings of "no rain". */
export function rainFrom(phrase: string): Rain {
  const text = phrase.toLowerCase()
  if (text.includes('tiada hujan') || text.includes('berjerebu') || !text.trim()) return 'none'
  if (text.includes('ribut petir')) return 'storm'
  return text.includes('hujan') ? 'some' : 'none'
}

export function toDay(day: MetDay): WeatherDay {
  const parts: [When, Rain][] = [
    ['morning', rainFrom(day.morning_forecast)],
    ['afternoon', rainFrom(day.afternoon_forecast)],
    ['night', rainFrom(day.night_forecast)],
  ]
  const worst = parts.some(([, r]) => r === 'storm')
    ? 'storm'
    : parts.some(([, r]) => r === 'some')
      ? 'some'
      : 'none'
  return {
    date: day.date,
    rain: worst,
    when: parts.filter(([, r]) => r !== 'none').map(([w]) => w),
    min: day.min_temp,
    max: day.max_temp,
  }
}

export async function weather(cell: string): Promise<Response> {
  const match = /^(-?\d{1,4}):(-?\d{1,5})$/.exec(cell)
  if (!match) throw new HttpError(404, 'not_found')
  const here = { lat: (Number(match[1]) + 0.5) / 20, lon: (Number(match[2]) + 0.5) / 20 }
  const area = weatherAreas.reduce((best, candidate) =>
    distanceKm(here, candidate) < distanceKm(here, best) ? candidate : best,
  )
  // Singapore, southern Thailand and Kalimantan have no MET forecast.
  if (distanceKm(here, area) > 120) return json({ area: null, days: [] })
  const response = await fetch(
    `https://api.data.gov.my/weather/forecast/?contains=${area.id}@location__location_id&limit=20`,
    { signal: AbortSignal.timeout(8_000), cf: { cacheTtl: 10_800, cacheEverything: true } },
  )
  if (!response.ok) throw new HttpError(502, 'weather_unavailable')
  const days = ((await response.json()) as MetDay[])
    .map(toDay)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
  return json({ area: area.name, days }, 200, {
    'cache-control': 'public, max-age=10800, stale-while-revalidate=43200',
  })
}
