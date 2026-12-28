import {
  daysBetween,
  type FillAdvice,
  type FillContext,
  fillAdvice,
  formatRm,
  type Grade,
  type QuotaState,
  type Vehicle,
  type VehicleSummary,
} from '@kete/shared'
import type { TFunction } from 'i18next'
import { sayDate, today } from '@/lib/dates'
import { createJsonStore } from '@/lib/store'

/**
 * What each vehicle would take right now. Kept outside the garage's own store so
 * the evening price check can say what a new price means without opening it.
 */
const store = createJsonStore<FillContext[]>('kete-fill-context', (v) =>
  Array.isArray(v) ? (v as FillContext[]) : [],
)
const KEY = 'all'
export const saveFillContexts = (contexts: FillContext[]) => store.set(KEY, contexts)
const fillContexts = () => store.get(KEY)
export const forgetFillContexts = () => store.remove(KEY)

export function fillContextOf(
  vehicle: Vehicle,
  summary: VehicleSummary,
  quota: QuotaState | null,
): FillContext | null {
  if (vehicle.power === 'ev' || !vehicle.tank_ml || !vehicle.grade) return null
  return {
    vehicleId: vehicle.id,
    grade: vehicle.grade,
    region: vehicle.region,
    // Never logged a full tank: half of one is as good a guess as any.
    roomMl: Math.max(0, vehicle.tank_ml - (summary.level?.leftMl ?? vehicle.tank_ml / 2)),
    budiLeftMl: quota?.leftMl ?? 0,
    resetsOn: quota?.resetsOn,
    nextQuotaMl: quota?.nextQuotaMl,
  }
}

// The evening alert and the card must explain the same saving, even when
// the market price moves the other way or a different grade makes the news.
export function fillMessage(t: TFunction, advice: FillAdvice, grade: Grade, now = today()) {
  const date = advice.reset ?? advice.from
  const name = sayDate(date, now)
  const day =
    Math.abs(daysBetween(now, date)) <= 1 ? name.toLowerCase() : t('insights.onDay', { day: name })
  const names = { grade: t(`grades.${grade}`), sen: advice.bySen }
  const title = advice.reset
    ? t('insights.reset', { day })
    : advice.when === 'tonight'
      ? t('insights.tonight', names)
      : t('insights.wait', { ...names, day })
  const body = t(advice.when === 'tonight' ? 'insights.tonightDetail' : 'insights.waitDetail', {
    amount: formatRm(advice.savesSen),
  })
  return { title, body }
}

/** The vehicle a price change matters most to, and what to do about it. */
export function bestAdvice(
  weeks: Parameters<typeof fillAdvice>[0],
  today: string,
): { advice: FillAdvice; context: FillContext } | null {
  return fillContexts().reduce<{ advice: FillAdvice; context: FillContext } | null>(
    (best, context) => {
      const advice = fillAdvice(weeks, today, context)
      return advice && (!best || advice.savesSen > best.advice.savesSen)
        ? { advice, context }
        : best
    },
    null,
  )
}
