/**
 * Numbers as text, the same in every language here.
 *
 * Malaysia writes 1,234.56 in English and Malay alike, so grouping is done by
 * hand: `Intl` in Hermes costs milliseconds per call and answers by the phone's
 * own locale, which may be neither.
 */

export function group(value: number): string {
  const sign = value < 0 ? '-' : ''
  const digits = String(Math.abs(Math.trunc(value)))
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

export function decimal(value: number, places: number): string {
  const fixed = Math.abs(value).toFixed(places)
  const [whole, rest] = fixed.split('.') as [string, string?]
  const sign = value < 0 && Number(fixed) !== 0 ? '-' : ''
  return `${sign}${group(Number(whole))}${rest ? `.${rest}` : ''}`
}

/** Ringgit and sen apart, because sen are drawn smaller. */
export function ringgit(sen: number): { sign: string; rm: string; sen: string } {
  const rounded = Math.round(Math.abs(sen))
  return {
    sign: sen < 0 && rounded !== 0 ? '-' : '',
    rm: group(Math.floor(rounded / 100)),
    sen: String(rounded % 100).padStart(2, '0'),
  }
}

/** `RM60.00`. RM touches the number and sen are always shown. */
export function formatRm(sen: number): string {
  const parts = ringgit(sen)
  return `${parts.sign}RM${parts.rm}.${parts.sen}`
}

/** `60.00`, for columns where RM is already said. */
export function formatAmount(sen: number): string {
  const parts = ringgit(sen)
  return `${parts.sign}${parts.rm}.${parts.sen}`
}

/** `RM60`, dropping the sen only when there are none. For buttons and chips. */
export function formatRmShort(sen: number): string {
  return Math.round(sen) % 100 === 0 ? formatRm(sen).slice(0, -3) : formatRm(sen)
}

/** `30.15`, `30`, or `4.5`: as many decimals as the volume has, two at most. */
export function formatLitres(ml: number, places?: number): string {
  if (places !== undefined) return decimal(ml / 1000, places)
  return trimZeros(decimal(ml / 1000, 2))
}

export function formatKwh(wh: number, places = 1): string {
  return trimZeros(decimal(wh / 1000, places))
}

function trimZeros(text: string): string {
  return text.includes('.') ? text.replace(/0+$/, '').replace(/\.$/, '') : text
}

export const formatKm = (km: number): string => group(Math.round(km))

/** Cost per kilometre is said in sen: 20.7 sen, never RM0.21. */
export const formatSen = (sen: number): string => decimal(sen, 1)

/** Kilometres a litre the other way up, for people who think in litres per 100 km. */
export const litresPer100 = (kmPerL: number): number => (kmPerL > 0 ? 100 / kmPerL : 0)
