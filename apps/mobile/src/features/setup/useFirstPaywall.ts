import { useRouter } from 'expo-router'
import { useLayoutEffect, useRef, useState } from 'react'
import { useOwnGarage, useSyncStatus } from '@/data'
import { useTablesNow } from '@/data/garage'
import { joinWaiting } from '@/lib/pending-join'

/**
 * Kete Pro, once, over the dash of an account that has just been made. Closing it
 * leaves them on the dash.
 *
 * New means the first answer from the server has no vehicle in it, not even a sold one.
 * Somebody who came by an invite is joining a garage, and is shown that instead.
 */
export function useFirstPaywall(): void {
  const router = useRouter()
  const { ready } = useSyncStatus()
  const own = useOwnGarage()
  const tables = useTablesNow()
  const [invited] = useState(joinWaiting)
  // An account this phone already knows was ready from the start.
  const settled = useRef(ready)
  useLayoutEffect(() => {
    if (settled.current || !ready || !own) return
    settled.current = true
    if (invited || own.pro || Object.keys(tables().vehicle).length > 0) return
    router.push('/settings/pro')
  }, [ready, own, invited, tables, router])
}
