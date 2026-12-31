import { addDays, addMonths, type DateString, dateOf, startOfDate } from './time.ts'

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

/** How long a trial is, as the store counts it: a month is a month, not thirty days. */
export interface TrialLength {
  unit: 'days' | 'months'
  count: number
}

/**
 * How many days before the first payment somebody is reminded of it. The stores want a trial
 * cancelled a full day before it ends, so the day before would be too late for some.
 */
export const TRIAL_NOTICE_DAYS = 2
const NOTICE_HOUR = 10

const noticeAt = (endsOn: DateString) =>
  startOfDate(addDays(endsOn, -TRIAL_NOTICE_DAYS)) + NOTICE_HOUR * 3_600_000

/** What will happen on which day, for a trial that starts now. A very short one has no reminder. */
export function trialDates(
  { unit, count }: TrialLength,
  now: number,
): { endsOn: DateString; noticeOn: DateString | null } {
  const today = dateOf(now)
  const endsOn = unit === 'days' ? addDays(today, count) : addMonths(today, count)
  const at = noticeAt(endsOn)
  return { endsOn, noticeOn: at > now && dateOf(at) > today ? dateOf(at) : null }
}

/** When to remind somebody that their trial turns into a payment, or null when it will not. */
export function trialNotice(
  subscription: { trial: boolean; renews: boolean; expires_at: number | null } | null | undefined,
  now: number,
): { at: number; endsOn: DateString } | null {
  if (!subscription?.trial || !subscription.renews || subscription.expires_at === null) return null
  const endsOn = dateOf(subscription.expires_at)
  const at = noticeAt(endsOn)
  return at > now ? { at, endsOn } : null
}
