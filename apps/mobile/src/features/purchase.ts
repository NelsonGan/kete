import { useCallback, useEffect, useRef } from 'react'
import { useAccount, useOwnGarage, useSync } from '@/data'
import { api } from '@/data/api'
import { reportError } from '@/lib/errors'
import { stopWaiting, useWaiting, whenPaid } from '@/lib/purchases'

/** The server asks RevenueCat itself. Until it agrees, nothing is unlocked. */
export function useConfirmPurchase(): () => Promise<boolean> {
  const { refetch } = useAccount()
  const sync = useSync()
  return useCallback(async () => {
    await api('/v1/account/purchased', { method: 'POST', json: {} }).catch((error) =>
      reportError(error, { where: 'confirm purchase' }),
    )
    const [answer] = await Promise.all([refetch(), sync()])
    const on = answer.data?.personalPro ?? Boolean(answer.data?.subscription)
    if (on) stopWaiting()
    return on
  }, [refetch, sync])
}

/** Turns Pro on for a payment that was made or approved after the store's sheet closed. */
export function useWaitingPurchase(userId: string): void {
  const waits = useWaiting(userId)
  const confirm = useConfirmPurchase()
  const latest = useRef(confirm)
  latest.current = confirm
  useEffect(() => {
    if (!waits) return
    let busy = false
    // RevenueCat can say it more than once. Once is enough, unless the server did not agree.
    return whenPaid(userId, () => {
      if (busy) return
      busy = true
      void latest.current().then((on) => {
        busy = on
      })
    })
  }, [waits, userId])

  // The garage syncs whenever the app comes to the front, and the account does not.
  const { refetch } = useAccount()
  const pro = useOwnGarage()?.pro
  const before = useRef(pro)
  useEffect(() => {
    if (before.current !== undefined && pro !== undefined && before.current !== pro) void refetch()
    before.current = pro
  }, [pro, refetch])
}
