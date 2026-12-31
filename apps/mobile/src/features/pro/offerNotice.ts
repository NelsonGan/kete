import { TRIAL_NOTICE_DAYS } from '@kete/shared'
import type { TFunction } from 'i18next'
import { Alert, Linking } from 'react-native'
import { track } from '@/lib/analytics'
import { reportError } from '@/lib/errors'
import { askToNotify, notifyState } from '@/lib/notify'

/**
 * The screen a trial was started on promises a reminder before it ends. Somebody whose
 * notifications are off is asked once, right after. The system's own question only comes
 * after a yes here, because it can only ever be asked once. `useReminderPlan` books it.
 */
export async function offerNotice(t: TFunction): Promise<void> {
  try {
    const state = await notifyState()
    if (state === 'allowed') return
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
