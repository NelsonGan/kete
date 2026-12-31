import { useRouter } from 'expo-router'
import { useLayoutEffect, useRef } from 'react'
import { useGarages, useSyncStatus } from '@/data'
import { useTablesNow } from '@/data/garage'
import { reportError } from '@/lib/errors'
import { cameByInvite, forgetInvited } from '@/lib/pending-join'
import { proScreen } from '@/lib/pro'
import { createJsonStore } from '@/lib/store'

/** The accounts this phone has already decided about, so signing in again does not ask again. */
const decided = createJsonStore<boolean>('kete-first-paywall', (v) => v === true)

/**
 * Kete Pro, once, over the dash of an account that has just been made. Closing it
 * leaves them on the dash.
 *
 * New means the first answer from the server has no vehicle in it, not even a sold one,
 * and no garage but their own. Somebody who came by an invite is joining one, and is
 * shown that instead.
 */
export function useFirstPaywall(userId: string): void {
  const router = useRouter()
  const { ready } = useSyncStatus()
  const garages = useGarages()
  const tables = useTablesNow()
  // An account this phone already knows was ready from the start.
  const settled = useRef(ready)
  useLayoutEffect(() => {
    if (settled.current || !ready || !garages.length) return
    settled.current = true
    const invited = cameByInvite()
    forgetInvited()
    if (decided.get(userId)) return
    try {
      decided.set(userId, true)
    } catch (error) {
      // No room on the phone to remember it. Better never than every time.
      reportError(error, { where: 'first paywall' })
      return
    }
    const known = garages.length > 1 || garages.some((g) => g.pro)
    if (known || invited || Object.keys(tables().vehicle).length > 0) return
    router.push(proScreen('first'))
  }, [ready, garages, tables, router, userId])
}
