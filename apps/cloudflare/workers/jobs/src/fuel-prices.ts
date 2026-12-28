import { BUDI_FROM, isDateString, type PriceWeek } from '@kete/shared'
import { type Env, readJson } from './env.ts'

interface Level {
  date: string
  series_type: string
  ron95: number
  ron95_budi95: number | null
  ron97: number
  diesel: number
  diesel_budi: number | null
  diesel_eastmsia: number
}

const sen = (value: number | null) => (typeof value === 'number' ? Math.round(value * 100) : 0)

function week(row: Level): PriceWeek {
  return {
    date: row.date,
    ron95: sen(row.ron95),
    ron95_budi: sen(row.date < BUDI_FROM['95'] ? row.ron95 : row.ron95_budi95),
    ron97: sen(row.ron97),
    diesel: sen(row.diesel),
    diesel_budi: sen(row.date < BUDI_FROM.diesel ? row.diesel : row.diesel_budi),
    diesel_east: sen(row.diesel_eastmsia),
  }
}

const grades = ['ron95', 'ron95_budi', 'ron97', 'diesel', 'diesel_budi', 'diesel_east'] as const

export async function fuelPrices({ COMMON }: Env) {
  const { results } = await COMMON.prepare(
    'SELECT * FROM fuel_price ORDER BY date DESC LIMIT 8',
  ).all<PriceWeek>()
  const limit = results.length ? 10 : 260
  const rows = await readJson<Level[]>(
    `https://api.data.gov.my/data-catalogue/?id=fuelprice&limit=${limit}&sort=-date`,
  )
  const weeks = rows
    .filter((r) => r.series_type === 'level')
    .map(week)
    .sort((a, b) => a.date.localeCompare(b.date))
  if (!weeks.length) throw new Error('No fuel price levels')
  const writes = []
  let previous: PriceWeek | undefined
  // East Malaysia joined the national diesel price on 1 July 2026.
  // Keep the first week too once a later observation confirms the jump.
  const transition = weeks.find((w) => w.date === BUDI_FROM.diesel && w.diesel_east === w.diesel)

  const confirmedTransition =
    transition &&
    weeks.some(
      (w) =>
        w.date > transition.date &&
        w.diesel_east === w.diesel &&
        w.diesel_east === transition.diesel_east,
    )
  for (const w of weeks) {
    const baseline =
      results.find((r) => r.date === w.date) ?? previous ?? results.find((r) => r.date < w.date)
    const valid =
      isDateString(w.date) &&
      grades.every((k) => {
        if (!Number.isSafeInteger(w[k]) || w[k] <= 0) return false
        if (!baseline) return true
        const confirmed =
          k === 'diesel_east' &&
          transition &&
          baseline.date < transition.date &&
          confirmedTransition &&
          w.date >= transition.date &&
          w.diesel_east === w.diesel &&
          w.diesel_east === transition.diesel_east
        return confirmed || Math.abs(w[k] - baseline[k]) * 10 <= baseline[k] * 6
      })
    if (!valid) {
      console.warn('Skipping suspect fuel prices', w.date)
      continue
    }
    previous = w
    writes.push(
      COMMON.prepare(`INSERT INTO fuel_price (date,ron95,ron95_budi,ron97,diesel,diesel_budi,diesel_east)
        VALUES (?,?,?,?,?,?,?) ON CONFLICT(date) DO UPDATE SET
        ron95=excluded.ron95,ron95_budi=excluded.ron95_budi,ron97=excluded.ron97,
        diesel=excluded.diesel,diesel_budi=excluded.diesel_budi,diesel_east=excluded.diesel_east`).bind(
        w.date,
        ...grades.map((k) => w[k]),
      ),
    )
  }
  if (writes.length) await COMMON.batch(writes)
  return { written: writes.length, skipped: weeks.length - writes.length }
}
