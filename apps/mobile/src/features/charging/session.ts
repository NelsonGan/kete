import { chargeCurveKw } from '@kete/shared'
import { createJsonStore } from '@/lib/store'

/** A charge going on now. Only when it began is kept, so the app can be closed meanwhile. */
export interface ChargingSession {
  vehicleId: string
  startedAt: number
  from: number
  target: number
  kw: number
  priceSen: number
}

const store = createJsonStore<ChargingSession | null>('kete-charging', (v) =>
  v && typeof v === 'object' && 'startedAt' in v ? (v as ChargingSession) : null,
)
const KEY = 'now'
export const useCharging = () => store.useValue(KEY)
export const setCharging = (session: ChargingSession | null) =>
  session ? store.set(KEY, session) : store.remove(KEY)

const FAST = 25

/** How far a charge has got after some minutes, half a percent at a time along the usual curve. */
export function chargedTo(
  session: ChargingSession,
  batteryWh: number,
  at: number,
): { percent: number; kw: number; wh: number } {
  let left = Math.max(0, (at - session.startedAt) / 3_600_000)
  let percent = session.from
  const power = (p: number) => (session.kw >= FAST ? chargeCurveKw(p, session.kw) : session.kw)
  while (percent < 100) {
    const hours = ((0.5 / 100) * (batteryWh / 1000)) / power(percent + 0.25)
    if (hours > left) {
      percent += 0.5 * (left / hours)
      break
    }
    left -= hours
    percent += 0.5
  }
  return {
    percent: Math.min(100, percent),
    kw: percent >= 100 ? 0 : power(percent),
    wh: ((Math.min(100, percent) - session.from) / 100) * batteryWh,
  }
}
