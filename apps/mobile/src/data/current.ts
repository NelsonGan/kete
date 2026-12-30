import type { Vehicle } from '@kete/shared'
import { useCallback, useEffect } from 'react'
import { createJsonStore } from '@/lib/store'
import { useTablesNow, useVehicles } from './garage'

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

/**
 * Keeps the one nobody chose as if they had. Otherwise putting another vehicle first, here or
 * on somebody else's phone, would change what this phone is logging for.
 */
export function useKeepCurrent(): void {
  const [current, choose] = useCurrentVehicle()
  const tables = useTablesNow()
  const id = current?.id
  useEffect(() => {
    // A setup may have arrived since this was drawn, with the vehicle it was for.
    const chosen = tables().vehicle[store.get(KEY) ?? '']
    if (id && chosen?.archived_at !== null) choose(id)
  }, [id, choose, tables])
}

export const forgetCurrent = () => store.remove(KEY)
