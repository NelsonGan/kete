/**
 * How many percent less a year costs than twelve months, or null when it is hardly worth
 * saying or the two cannot be compared.
 */
export function yearlySaving(
  yearly: { price: number; currencyCode: string } | undefined,
  monthly: { price: number; currencyCode: string } | undefined,
): number | null {
  if (!yearly || !monthly || yearly.currencyCode !== monthly.currencyCode) return null
  const year = monthly.price * 12
  if (!(yearly.price > 0) || !(monthly.price > 0) || !Number.isFinite(year)) return null
  // Down, so that the page never promises more than there is.
  const percent = Math.floor((1 - yearly.price / year) * 100 + 1e-9)
  return percent >= 5 && percent < 100 ? percent : null
}
