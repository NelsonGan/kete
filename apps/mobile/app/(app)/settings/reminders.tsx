import * as Linking from 'expo-linking'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AppState } from 'react-native'
import { type Choices, setChoice, useChoices } from '@/features/reminders/choices'
import { watchPrices } from '@/features/reminders/prices'
import { track } from '@/lib/analytics'
import { askToNotify, type NotifyState, notifyState } from '@/lib/notify'
import { Button, Card, Empty, Row, Rows, Screen, Toggle, TopBar } from '@/ui'

export default function Reminders() {
  const { t } = useTranslation()
  const choices = useChoices()
  const [state, setState] = useState<NotifyState | null>(null)
  useEffect(() => {
    const check = () => void notifyState().then(setState)
    check()
    const front = AppState.addEventListener('change', (s) => s === 'active' && check())
    return () => front.remove()
  }, [])
  const allow = async () => {
    if (state === 'refused') await Linking.openSettings()
    else {
      const allowed = await askToNotify()
      track('Reminders Answered', { allowed, where: 'settings' })
      setState(allowed ? 'allowed' : 'refused')
    }
  }
  const row = (key: keyof Choices, title: string, detail: string | null) => (
    <Row
      title={title}
      titleLines={2}
      detail={detail}
      end={
        <Toggle
          label={title}
          on={choices[key]}
          onChange={(on) => {
            setChoice(key, on)
            if (key === 'prices') void watchPrices(on)
          }}
        />
      }
    />
  )
  return (
    <Screen bar={<TopBar title={t('reminders.title')} />}>
      {state === 'ask' || state === 'refused' ? (
        <Empty
          icon="bell-fill"
          title={t(state === 'refused' ? 'reminders.refused' : 'reminders.askTitle')}
          detail={t('reminders.askDetail')}
        >
          <Button
            title={t(state === 'refused' ? 'scan.openSettings' : 'reminders.allow')}
            onPress={() => void allow()}
          />
        </Empty>
      ) : null}
      {state === 'allowed' ? (
        <Card className="py-1">
          <Rows>
            {row('care', t('reminders.care'), null)}
            {row('cover', t('reminders.cover'), null)}
            {row('prices', t('reminders.prices'), t('reminders.pricesDetail'))}
            {row('quota', t('reminders.quota'), t('reminders.quotaDetail'))}
            {row('odometer', t('reminders.odometer'), t('reminders.odometerDetail'))}
          </Rows>
        </Card>
      ) : null}
    </Screen>
  )
}
