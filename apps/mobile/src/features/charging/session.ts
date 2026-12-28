import type { ChargingSession } from '@kete/shared'
import { createJsonStore } from '@/lib/store'

const store = createJsonStore<ChargingSession | null>('kete-charging', (v) =>
  v && typeof v === 'object' && 'startedAt' in v ? (v as ChargingSession) : null,
)
const KEY = 'now'
export const useCharging = () => store.useValue(KEY)
export const setCharging = (session: ChargingSession | null) =>
  session ? store.set(KEY, session) : store.remove(KEY)
