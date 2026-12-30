import type { Grade, Region } from './schema.ts'
import { type DateString, dateOf } from './time.ts'

/**
 * One week of pump prices, in sen a litre, from the Ministry of Finance through
 * data.gov.my. `date` is the first day the prices apply.
 */
export interface PriceWeek {
  date: DateString
  ron95: number
  /** What a MyKad holder pays within the BUDI95 quota. */
  ron95_budi: number
  ron97: number
  diesel: number
  diesel_budi: number
  /** Sabah, Sarawak and Labuan. */
  diesel_east: number
}

/** Fill gaps in older imports, keeping any corrections from the server. */
export function priceHistory(
  bundled: readonly PriceWeek[],
  fetched: readonly PriceWeek[],
): PriceWeek[] {
  const byDate = new Map(bundled.map((week) => [week.date, week]))
  for (const week of fetched) byDate.set(week.date, week)
  return [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date))
}

/** The prices in force on a day: the newest week that had started by then. */
export function pricesOn(weeks: readonly PriceWeek[], date: DateString): PriceWeek | null {
  let found: PriceWeek | null = null
  for (const week of weeks) {
    if (week.date <= date && (!found || week.date > found.date)) found = week
  }
  // A fill older than the history we hold is priced at the oldest week, which
  // is nearer the truth than today's price.
  if (!found && weeks.length) {
    found = weeks.reduce((a, b) => (a.date < b.date ? a : b))
  }
  return found
}

const isEast = (region: Region) => region === 'sabah' || region === 'sarawak' || region === 'labuan'

/** What a litre costs with no subsidy, which is what every litre past a quota costs. */
export function marketPrice(week: PriceWeek, grade: Grade, region: Region = 'peninsular'): number {
  if (grade === '95') return week.ron95
  if (grade === '97') return week.ron97
  return isEast(region) ? week.diesel_east : week.diesel
}

// Earlier imports fill the required price columns with market prices. Those
// placeholders do not mean the driver could draw on a quota.
export const BUDI_FROM = { '95': '2025-09-30', diesel: '2026-07-01' } as const

/** What a litre costs within a BUDI quota, or null for a fuel that has none. */
export function budiPrice(week: PriceWeek, grade: Grade, date = week.date): number | null {
  if (grade === '97' || date < BUDI_FROM[grade] || week.date < BUDI_FROM[grade]) return null
  return grade === '95' ? week.ron95_budi : week.diesel_budi
}

/**
 * What this driver pays for a litre. `marketSen` is the price past their quota, and
 * null when they pay the market price already: no quota, or a fuel that has none.
 */
export function litrePrice(
  week: PriceWeek,
  grade: Grade,
  region: Region | undefined,
  hasBudi: boolean,
): { sen: number; marketSen: number | null } {
  const market = marketPrice(week, grade, region)
  const budi = hasBudi ? budiPrice(week, grade) : null
  return budi === null ? { sen: market, marketSen: null } : { sen: budi, marketSen: market }
}

export interface PumpQuote {
  amount_sen: number
  litres_ml: number
  budi_ml: number
  price_sen: number
  market_sen: number
}

interface QuoteInput {
  week: PriceWeek
  grade: Grade
  region?: Region
  date?: DateString
  /** Litres left on the driver's quota, or 0 for somebody without one. */
  budiLeftMl: number
}

/** Pumps show two decimals of a litre, so a worked-out volume has two as well. */
const toPumpMl = (ml: number) => Math.round(ml / 10) * 10

/**
 * Litres for an amount of ringgit, the way the pump splits it: quota litres
 * first, then the market price for the rest.
 */
export function quoteForAmount(amountSen: number, input: QuoteInput): PumpQuote {
  const market = marketPrice(input.week, input.grade, input.region)
  const budi = budiPrice(input.week, input.grade, input.date)
  if (budi === null || input.budiLeftMl <= 0) {
    return {
      amount_sen: amountSen,
      litres_ml: toPumpMl((amountSen / market) * 1000),
      budi_ml: 0,
      price_sen: market,
      market_sen: market,
    }
  }
  const quotaCostSen = (input.budiLeftMl / 1000) * budi
  if (amountSen <= quotaCostSen) {
    const litres = toPumpMl((amountSen / budi) * 1000)
    return {
      amount_sen: amountSen,
      litres_ml: litres,
      budi_ml: litres,
      price_sen: budi,
      market_sen: market,
    }
  }
  const rest = toPumpMl(((amountSen - quotaCostSen) / market) * 1000)
  return {
    amount_sen: amountSen,
    litres_ml: input.budiLeftMl + rest,
    budi_ml: input.budiLeftMl,
    price_sen: budi,
    market_sen: market,
  }
}

/** Ringgit for a number of litres, split the same way. */
export function quoteForLitres(litresMl: number, input: QuoteInput): PumpQuote {
  const market = marketPrice(input.week, input.grade, input.region)
  const budi = budiPrice(input.week, input.grade, input.date)
  const budiMl = budi === null ? 0 : Math.min(litresMl, Math.max(0, input.budiLeftMl))
  const cost = (budiMl / 1000) * (budi ?? 0) + ((litresMl - budiMl) / 1000) * market
  return {
    amount_sen: Math.round(cost),
    litres_ml: litresMl,
    budi_ml: budiMl,
    price_sen: budiMl > 0 && budi !== null ? budi : market,
    market_sen: market,
  }
}

/**
 * Whether two figures are what the pump's own meter shows. It counts every litre at the
 * market price, and a BUDI subsidy only comes off when the driver pays.
 */
export function isMeterReading(amountSen: number, litresMl: number, input: QuoteInput): boolean {
  const market = marketPrice(input.week, input.grade, input.region)
  const budi = budiPrice(input.week, input.grade, input.date)
  if (budi === null || market <= budi || litresMl <= 0) return false
  // Rounding only: a sen on the amount, and half of the last decimal on the litres.
  return Math.abs(amountSen - (litresMl / 1000) * market) <= 1 + market * 0.005
}

/**
 * Both figures came from the pump or its receipt. A meter reading by somebody with quota
 * left becomes what they paid. Otherwise infer the split, allowing for pump rounding.
 */
export function quoteForReceipt(
  amountSen: number,
  litresMl: number,
  input: QuoteInput,
  usedCard: boolean,
): PumpQuote {
  if (usedCard && input.budiLeftMl > 0 && isMeterReading(amountSen, litresMl, input)) {
    const quote = quoteForLitres(litresMl, input)
    // With only drops of quota left, rounding can come to more than the meter showed.
    if (quote.amount_sen < amountSen) return quote
  }
  const paid = litresMl ? (amountSen * 1000) / litresMl : 0
  const market = marketPrice(input.week, input.grade, input.region)
  const budi = budiPrice(input.week, input.grade, input.date)
  const share =
    !usedCard || budi === null || market === budi ? 0 : (market - paid) / (market - budi)
  return {
    amount_sen: amountSen,
    litres_ml: litresMl,
    budi_ml: share > 0.97 ? litresMl : share < 0.03 ? 0 : Math.round(litresMl * share),
    price_sen: Math.min(10_000, Math.round(paid)),
    market_sen: market,
  }
}

interface FillPart {
  litres_ml: number
  price_sen: number
  amount_sen: number
}

/**
 * The two prices of a fill that went past the quota, which add up to what was paid.
 * Null for a fill at one price, or one whose figures do not split.
 */
export function fillParts(
  amountSen: number,
  detail: Pick<PumpQuote, 'litres_ml' | 'budi_ml' | 'price_sen'> & { market_sen: number | null },
): { budi: FillPart; market: FillPart } | null {
  const { litres_ml, budi_ml, price_sen, market_sen } = detail
  const past = litres_ml - budi_ml
  // Less than the pump shows is not a part of its own.
  if (!market_sen || budi_ml < 10 || past < 10) return null
  const pastSen = marketCost(past, market_sen)
  const budiSen = amountSen - pastSen
  // A fill typed from a receipt holds the average price, so the BUDI one is worked back, which
  // a sen of rounding throws off on a small part. For the rest the saved price is exact.
  // `quoteForReceipt` never leaves under 3% past the quota, so a smaller part is not one.
  const average =
    past >= litres_ml * 0.03 && price_sen === Math.round((amountSen * 1000) / litres_ml)
  if (average && budi_ml < 500) return null
  const exact = !average && Math.abs((budi_ml / 1000) * price_sen - budiSen) <= 3
  const price = exact ? price_sen : Math.round((budiSen * 1000) / budi_ml)
  if (budiSen <= 0 || pastSen <= 0 || price <= 0 || price >= market_sen) return null
  return {
    budi: { litres_ml: budi_ml, price_sen: price, amount_sen: budiSen },
    market: { litres_ml: past, price_sen: market_sen, amount_sen: pastSen },
  }
}

/** What the same fill would have cost with no subsidy at all. */
export function marketCost(litresMl: number, marketSen: number): number {
  return Math.round((litresMl / 1000) * marketSen)
}

/**
 * Prices are announced on Wednesday evening and apply from midnight, so the next
 * change is the Thursday after the newest week's start.
 */
export function nextPriceDate(at: number): DateString {
  const date = dateOf(at)
  const day = (new Date(`${date}T00:00:00Z`).getUTCDay() + 7) % 7 // 0 is Sunday
  const toThursday = (4 - day + 7) % 7 || 7
  const next = new Date(`${date}T00:00:00Z`)
  next.setUTCDate(next.getUTCDate() + toThursday)
  return next.toISOString().slice(0, 10)
}

/** What to say about a week that has not started yet, or nothing when no price moved. */
export function priceNews(
  weeks: readonly PriceWeek[],
  today: string,
): { date: string; grade: Grade; from: number; to: number } | null {
  const sorted = [...weeks].sort((a, b) => (a.date < b.date ? -1 : 1))
  const next = sorted.find((w) => w.date > today)
  const now = sorted.findLast((w) => w.date <= today)
  if (!next || !now) return null
  // RON97 first: it is the one everybody who pays market price watches.
  for (const grade of ['97', '95', 'diesel'] as const) {
    const from = marketPrice(now, grade)
    const to = marketPrice(next, grade)
    if (from !== to) return { date: next.date, grade, from, to }
  }
  return null
}
