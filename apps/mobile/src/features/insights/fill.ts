import {
  type FillAdvice,
  type FillContext,
  fillAdvice,
  type QuotaState,
  type Vehicle,
  type VehicleSummary,
} from '@kete/shared'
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
