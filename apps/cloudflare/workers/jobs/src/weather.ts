import { weatherAreas } from '@kete/data'
import { isDateString } from '@kete/shared'
import { type Env, readJson } from './env.ts'

type Rain = 'none' | 'some' | 'storm'
type When = 'morning' | 'afternoon' | 'night'
interface Day {
  date: string
  rain: Rain
  when: When[]
  min: number
  max: number
}

interface MetDay {
  location: { location_id: string }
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

export function toDay(day: MetDay): Day {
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

const BATCH = 100

/** Every district's week in one request, kept so no phone ever waits on MET. */
export async function forecast({ COMMON }: Env) {
  const known = new Set(weatherAreas.map((a) => a.id))
  const rows = await readJson<MetDay[]>(
    'https://api.data.gov.my/weather/forecast/?contains=Ds@location__location_id&limit=3000',
  )
  const good = rows.filter((r) => known.has(r.location?.location_id) && isDateString(r.date))
  // Half a country is an outage at the source, and yesterday's copy is better.
  const areas = new Set(good.map((r) => r.location.location_id))
  if (areas.size < known.size / 2) throw new Error(`Forecast for only ${areas.size} areas`)
  const oldest = good.map((r) => r.date).sort()[0] ?? ''
  const writes = [COMMON.prepare('DELETE FROM forecast WHERE date < ?1').bind(oldest)]
  for (const row of good) {
    const day = toDay(row)
    writes.push(
      COMMON.prepare(
        `INSERT INTO forecast (area, date, rain, parts, min, max) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT (area, date) DO UPDATE SET rain = excluded.rain, parts = excluded.parts,
           min = excluded.min, max = excluded.max`,
      ).bind(
        row.location.location_id,
        day.date,
        day.rain,
        JSON.stringify(day.when),
        day.min,
        day.max,
      ),
    )
  }
  for (let i = 0; i < writes.length; i += BATCH) await COMMON.batch(writes.slice(i, i + BATCH))
  return { areas: areas.size, days: good.length }
}
