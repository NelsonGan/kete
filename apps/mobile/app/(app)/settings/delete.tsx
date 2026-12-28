import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError, useOwnGarage, useSession } from '@/data'
import { api } from '@/data/api'
import { reportError } from '@/lib/errors'
import { forgetBuyer } from '@/lib/purchases'
import { Button, Notice, Screen, Text, TopBar, useLeave } from '@/ui'

export default function DeleteAccount() {
  const { t } = useTranslation()
  const leave = useLeave()
  const { signOut } = useSession()
  const garage = useOwnGarage()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const remove = async () => {
    setBusy(true)
    setProblem(null)
    try {
      await api('/v1/account', { method: 'DELETE', json: {}, timeoutMs: 40_000 })
      await forgetBuyer()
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
      {problem ? <Notice look="bad" icon="warning-circle-fill" title={problem} /> : null}
    </Screen>
  )
}
