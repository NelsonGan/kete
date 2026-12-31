import { TRIAL_NOTICE_DAYS, trialNotice } from '@kete/shared'
import type { TFunction } from 'i18next'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AppState, Linking } from 'react-native'
import { useAccount } from '@/data'
import { track } from '@/lib/analytics'
import { reportError } from '@/lib/errors'
import { askToNotify, notifyState } from '@/lib/notify'
import { createJsonStore } from '@/lib/store'

/** The trials somebody was asked about, by the moment they end. */
const store = createJsonStore<boolean>('kete-trial-notice', (v) => v === true)
/** The Pro screen closes and says that Pro is on first. */
const SETTLE = 1_800

/**
 * The Pro screen promises a reminder before a trial ends. Somebody whose notifications are
 * off is asked once for each trial, when the server has said that there is one, however it
 * was started. The system's own question only comes after a yes here, because it can only
 * ever be asked once. `useReminderPlan` books the reminder.
 */
export function useTrialNotice(userId: string): void {
  const { t } = useTranslation()
  const subscription = useAccount().data?.subscription
  const ends = trialNotice(subscription, Date.now()) ? subscription?.expires_at : null
  useEffect(() => {
    if (!ends) return
    const timer = setTimeout(() => void offerNotice(`${userId}:${ends}`, t), SETTLE)
    return () => clearTimeout(timer)
  }, [ends, userId, t])
}

export async function offerNotice(trial: string, t: TFunction): Promise<void> {
  try {
    if (store.get(trial) || AppState.currentState !== 'active') return
    const state = await notifyState()
    if (state === 'allowed') return
    store.set(trial, true)
    Alert.alert(t('trial.askTitle'), t('trial.askDetail', { count: TRIAL_NOTICE_DAYS }), [
      {
        text: t('trial.askNo'),
        style: 'cancel',
        onPress: () => track('Reminders Answered', { allowed: false, where: 'trial' }),
      },
      {
        text: t('trial.askYes'),
        onPress: () => {
          // Refused before, so only the phone's settings can turn them on.
          const answer = state === 'refused' ? Linking.openSettings() : askToNotify('trial')
          void Promise.resolve(answer).catch((error) =>
            reportError(error, { where: 'trial reminder' }),
          )
        },
      },
    ])
  } catch (error) {
    reportError(error, { where: 'trial reminder' })
  }
}
