import type { Vehicle } from '@kete/shared'
import { useCallback } from 'react'
import { createJsonStore } from '@/lib/store'
import { useVehicles } from './garage'

const store = createJsonStore<string | null>('kete-current', (v) =>
  typeof v === 'string' ? v : null,
)
const KEY = 'vehicle'

/** The vehicle the app is showing. The first one until somebody chooses another. */
export function useCurrentVehicle(): [Vehicle | null, (id: string) => void] {
  const vehicles = useVehicles()
  const id = store.useValue(KEY)
  const choose = useCallback((next: string) => store.set(KEY, next), [])
  return [vehicles.find((v) => v.id === id) ?? vehicles[0] ?? null, choose]
}

export const forgetCurrent = () => store.remove(KEY)
