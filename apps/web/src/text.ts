import { decimal, formatAmount, formatKm, formatRm, formatRmShort, type PriceWeek, ringgit } from '@kete/shared'
import type { Copy } from './copy/en.ts'
import type { Month, Ride, Supply } from './model.ts'

/** The words that change with the dial, for the build and for the browser alike. */
export type Spoken = Pick<Copy, 'dial' | 'receipt' | 'pump' | 'months'>

export const fill = (text: string, values: Record<string, string>): string =>
  text.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all)

/** A litre is priced in ringgit and a kWh, being less than one, in sen. */
const perUnit = (sen: number) =>
  sen < 100 ? `${decimal(sen, 1).replace(/\.0$/, '')} sen` : formatRm(sen)

const units = (thousandths: number) => decimal(thousandths / 1000, 1)

/** `24 Dec`, or `24 Dis`. */
export function dayText(date: string, months: readonly string[]): string {
  return `${Number(date.slice(8, 10))} ${months[Number(date.slice(5, 7)) - 1]}`
}

/**
 * What each `data-t` on the page says. The values are HTML, made of our own copy, a
 * name out of the catalogue and numbers. The plate is typed by the visitor, so it is
 * set as text and never comes through here.
 */
export function wordsFor(
  ride: Ride,
  state: { km: number; supply: Supply },
  month: Month,
  quotaLitres: number,
  { dial, receipt }: Spoken,
): Record<string, string> {
  const ev = ride.grade === null
  const amount = ringgit(month.energySen)
  const rate = perUnit(month.rate)
  const grade =
    (ride.grade === 'diesel' ? 'Diesel' : 'RON95') + (state.supply === 'budi' ? ' BUDI' : '')
  const past = month.past
  const within = month.energySen - (past?.sen ?? 0)
  return {
    label: ev ? dial.charge : ride.grade === 'diesel' ? dial.diesel : dial.fuel,
    rm: amount.rm,
    sen: `.${amount.sen}`,
    km: `${formatKm(state.km)} km`,
    goes: fill(dial.goes, {
      name: ride.name,
      value: decimal(ride.goes, 1),
      unit: ev ? 'km/kWh' : 'km/L',
      rate,
      measure: ev ? dial.kwh : dial.litre,
    }),
    past: past
      ? fill(dial.past, {
          litres: units(past.ml),
          quota: String(quotaLitres),
          rate: formatRm(past.rate),
        })
      : '',
    'r-name': `${ride.make} ${ride.name} ${ride.engine}`,
    'r-driven': fill(receipt.driven, { km: formatKm(state.km) }),
    'r-fuel': fill(ev ? receipt.charge : receipt.fuel, {
      grade,
      units: units(month.units - (past?.ml ?? 0)),
    }),
    'r-fuel-sen': formatAmount(within),
    'r-at': fill(receipt.at, { rate }),
    'r-past': past ? fill(receipt.past, { units: units(past.ml) }) : '',
    'r-past-sen': past ? formatAmount(past.sen) : '',
    'r-past-at': past ? fill(receipt.at, { rate: formatRm(past.rate) }) : '',
    'r-care-sen': formatAmount(month.careSen),
    'r-tax-sen': formatAmount(month.taxSen),
    'r-tax-year': fill(receipt.taxDetail, {
      amount: formatRmShort(month.taxYearSen),
      region: receipt.regions[month.region],
    }),
    'r-total': formatRm(month.totalSen),
    'r-each': fill(receipt.senKm, { sen: decimal(month.senPerKm, 1) }),
  }
}

export function pumpWords(week: PriceWeek, { pump, months }: Spoken): Record<string, string> {
  const rm = (sen: number) => decimal(sen / 100, 2)
  return {
    'p-from': fill(pump.from, { date: dayText(week.date, months) }),
    'p-95': rm(week.ron95_budi),
    'p-95-market': fill(pump.market, { price: formatRm(week.ron95) }),
    'p-97': rm(week.ron97),
    'p-d': rm(week.diesel_budi),
    'p-d-market': fill(pump.market, { price: formatRm(week.diesel) }),
  }
}
