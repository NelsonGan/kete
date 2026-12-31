import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { track } from '@/lib/analytics'
import { reportError } from '@/lib/errors'
import { askToNotify } from '@/lib/notify'
import { createJsonStore } from '@/lib/store'
import { Button, Card, Row, Tile } from '@/ui'
import { setChoice } from './choices'
import { watchPrices } from './prices'

const store = createJsonStore<boolean>('kete-offer', (v) => v === true)
const KEY = 'answered'
/** Setup asks the same thing, and it is only asked once. */
export const offerAnswered = () => store.set(KEY, true)

/**
 * Asks about reminders once, just after the first thing is logged: the moment
 * there is something to be reminded about. The system's own question only comes
 * after a yes here, because it can only ever be asked once.
 */
export function ReminderOffer() {
  const { t } = useTranslation()
  const answered = store.useValue(KEY)
  const [busy, setBusy] = useState(false)
  if (answered) return null
  const yes = async () => {
    setBusy(true)
    try {
      if (await askToNotify('offer')) {
        setChoice('prices', true)
        await watchPrices(true)
      }
      store.set(KEY, true)
    } catch (error) {
      reportError(error, { where: 'reminder offer' })
    } finally {
      setBusy(false)
    }
  }
  const no = () => {
    track('Reminders Answered', { allowed: false, where: 'offer' })
    store.set(KEY, true)
  }
  return (
    <Card className="gap-3 pt-2.5">
      <Row
        start={<Tile icon="bell-fill" />}
        title={t('offer.title')}
        titleLines={2}
        detail={t('offer.detail')}
        detailLines={3}
      />
      <View className="flex-row gap-2.5">
        <View className="flex-1">
          <Button look="quiet" size="md" title={t('offer.no')} disabled={busy} onPress={no} />
        </View>
        <View className="flex-1">
          <Button size="md" busy={busy} title={t('offer.yes')} onPress={() => void yes()} />
        </View>
      </View>
    </Card>
  )
}
