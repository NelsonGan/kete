import { createJsonStore } from '@/lib/store'

/** Where the car was left. Only ever on this phone: it is nobody else's business. */
export interface Spot {
  vehicleId: string
  at: number
  lat: number | null
  lon: number | null
  /** When what was paid for runs out. */
  until: number | null
  where: string | null
}

const store = createJsonStore<Spot | null>('kete-parked', (v) =>
  v && typeof v === 'object' && 'vehicleId' in v ? (v as Spot) : null,
)
const KEY = 'spot'
export const useSpot = () => store.useValue(KEY)
export const saveSpot = (spot: Spot | null) => (spot ? store.set(KEY, spot) : store.remove(KEY))
export const PARK_NOTICE = 'park'
/** Long enough to walk back from a shop. */
export const WARN_MINUTES = 10
