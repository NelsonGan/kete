import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError, useAccount, useOwnGarage, useSession } from '@/data'
import { api, authHeader, sessionGuard } from '@/data/api'
import { track } from '@/lib/analytics'
import { reportError } from '@/lib/errors'
import { manageSubscription } from '@/lib/purchases'
import { Button, Notice, Screen, Text, TopBar, useLeave } from '@/ui'

export default function DeleteAccount() {
  const { t } = useTranslation()
  const leave = useLeave()
  const { user, signOut, erase } = useSession()
  const garage = useOwnGarage()
  const { data: account, refetch } = useAccount()
  // What is kept on the phone can be from before they subscribed, or before they cancelled.
  useEffect(() => void refetch(), [refetch])
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const remove = async () => {
    setBusy(true)
    setProblem(null)
    const still = sessionGuard()
    try {
      await api('/v1/account', { method: 'DELETE', json: {}, timeoutMs: 40_000 })
      if (still()) track('Account Deleted', {})
      // Signed out while it was being deleted, and somebody else is in by now.
      else if (authHeader().authorization) {
        if (user) erase(user.id)
        return
      }
      await signOut()
    } catch (error) {
      if (!(error instanceof ApiError && error.offline))
        reportError(error, { where: 'delete account' })
      setProblem(t(error instanceof ApiError && error.offline ? 'offline' : 'somethingWrong'))
      setBusy(false)
    }
  }
  return (
    <Screen
      bar={<TopBar close />}
      className="gap-4 pt-6"
      footer={
        <>
          <Button
            look="danger"
            busy={busy}
            title={t('settings.deleteConfirm')}
            onPress={() => void remove()}
          />
          <Button look="quiet" title={t('cancel')} disabled={busy} onPress={leave} />
        </>
      }
    >
      <Text variant="title" accessibilityRole="header">
        {t('settings.deleteTitle')}
      </Text>
      <Text tone="ink2">{t('settings.deleteDetail')}</Text>
      {garage && garage.members.length > 1 ? (
        <Notice look="warn" icon="users-fill" title={t('settings.deleteOwned')} />
      ) : null}
      {account?.subscription?.renews ? (
        <>
          <Notice
            look="warn"
            icon="crown-simple-fill"
            title={t('settings.deleteRenews')}
            detail={t('settings.deleteRenewsDetail')}
          />
          <Button
            look="quiet"
            title={t('pro.manage')}
            onPress={() => void manageSubscription(account.subscription?.store)}
          />
        </>
      ) : null}
      {problem ? <Notice look="bad" icon="warning-circle-fill" title={problem} /> : null}
    </Screen>
  )
}
