import { useEffect } from 'react'
import { usePro, useSyncStatus, useVehicles } from '@/data'
import { useNow } from '@/data/summary'
import { useLanguage } from '@/i18n/language'
import { track } from '@/lib/analytics'
import { today } from '@/lib/dates'
import { createJsonStore } from '@/lib/store'

const store = createJsonStore<string | null>('kete-active', (v) =>
  typeof v === 'string' ? v : null,
)

/** Once a day, that Kete was opened, and by what sort of garage. */
export function useDailyActive(): void {
  const vehicles = useVehicles()
  const pro = usePro()
  const language = useLanguage()
  const { ready } = useSyncStatus()
  const now = useNow()
  useEffect(() => {
    const day = today()
    if (!ready || !now || store.get('day') === day) return
    store.set('day', day)
    track('App Active', {
      vehicles: vehicles.length,
      motorcycles: vehicles.filter((v) => v.kind === 'motorcycle').length,
      electric: vehicles.filter((v) => v.power === 'ev').length,
      pro,
      language,
    })
  }, [vehicles, pro, language, ready, now])
}
