import {
  decimal,
  formatAmount,
  formatKm,
  formatRm,
  formatRmShort,
  type PriceWeek,
  ringgit,
} from '@kete/shared'
import type { Copy } from './copy/en.ts'
import type { Month, Ride, Supply } from './model.ts'

/** The words that change with the dial, for the build and for the browser alike. */
export type Spoken = Pick<Copy, 'dial' | 'receipt' | 'pump' | 'months' | 'date' | 'sen'>

export const fill = (text: string, values: Record<string, string>): string =>
  text.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all)

/** A litre is priced in ringgit and a kWh, being less than one, in sen. */
const perUnit = (sen: number, word: string) =>
  sen < 100 ? `${decimal(sen, 1).replace(/\.0$/, '')} ${word}` : formatRm(sen)

/** A line on the receipt for the visitor to fill in. */
export const blank = (spoken: string): string =>
  `<span class="blank" aria-hidden="true"></span><span class="sr">${spoken}</span>`

const units = (thousandths: number) => decimal(thousandths / 1000, 1)

/** `24 Dec`, `24 Dis`, or `12月24日`. */
export const dayText = (date: string, { months, date: shape }: Spoken): string =>
  fill(shape, {
    day: String(Number(date.slice(8, 10))),
    month: months[Number(date.slice(5, 7)) - 1] ?? '',
  })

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
  { dial, receipt, sen }: Spoken,
): Record<string, string> {
  const ev = ride.grade === null
  const amount = ringgit(month.energySen)
  const rate = perUnit(month.rate, sen)
  const grade =
    (ride.grade === 'diesel' ? receipt.diesel : `RON${ride.grade}`) +
    (state.supply === 'budi' ? ' BUDI' : '')
  const past = month.past
  const within = month.energySen - (past?.sen ?? 0)
  return {
    label: ev ? dial.charge : ride.grade === 'diesel' ? dial.diesel : dial.fuel,
    rm: amount.rm,
    sen: `.${amount.sen}`,
    km: `${formatKm(state.km)} km`,
    goes: fill(ride.typical ? dial.typical[ride.kind] : dial.goes, {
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
    'r-at': fill(ev ? receipt.atKwh : receipt.at, { rate }),
    'r-past': past ? fill(receipt.past, { units: units(past.ml) }) : '',
    'r-past-sen': past ? formatAmount(past.sen) : '',
    'r-past-at': past ? fill(receipt.at, { rate: formatRm(past.rate) }) : '',
    'r-care': ev ? receipt.careEv : receipt.care,
    'r-care-sen': formatAmount(month.careSen),
    'r-tax-sen': month.taxSen === null ? blank(receipt.yours) : formatAmount(month.taxSen),
    'r-tax-year':
      month.taxYearSen === null
        ? ''
        : fill(receipt.taxDetail, {
            amount: formatRmShort(month.taxYearSen),
            region: receipt.regions[month.region],
          }),
    'r-total': formatRm(month.totalSen),
    'r-each': fill(receipt.senKm, { sen: decimal(month.senPerKm, 1) }),
  }
}

export function pumpWords(week: PriceWeek, spoken: Spoken): Record<string, string> {
  const { pump } = spoken
  const rm = (sen: number) => decimal(sen / 100, 2)
  return {
    'p-from': fill(pump.from, { date: dayText(week.date, spoken) }),
    'p-95': rm(week.ron95_budi),
    'p-95-market': fill(pump.market, { price: formatRm(week.ron95) }),
    'p-97': rm(week.ron97),
    'p-d': rm(week.diesel_budi),
    'p-d-market': fill(pump.market, { price: formatRm(week.diesel) }),
  }
}
