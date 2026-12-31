import { useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useVehicles } from '@/data'
import { setChoice } from '@/features/reminders/choices'
import { offerAnswered } from '@/features/reminders/Offer'
import { watchPrices } from '@/features/reminders/prices'
import { Step } from '@/features/setup/Step'
import { useTracks } from '@/features/tracks/choices'
import { track } from '@/lib/analytics'
import { reportError } from '@/lib/errors'
import { askToNotify } from '@/lib/notify'
import { Button, Card, Row, Rows, Toggle } from '@/ui'

/** Coming back to this step shows what was chosen, not what was suggested. */
let last: { care: boolean; cover: boolean; prices: boolean } | null = null

/** What to be told about. The phone's own question only follows a yes here: it is asked once. */
export default function SetupReminders() {
  const { t } = useTranslation()
  const router = useRouter()
  const tracks = useTracks()
  const petrol = useVehicles().some((v) => v.power !== 'ev')
  const [on, setOn] = useState(
    last ?? {
      care: tracks.includes('care'),
      cover: tracks.includes('cover'),
      prices: petrol && tracks.includes('prices'),
    },
  )
  const [busy, setBusy] = useState(false)
  const next = async (yes: boolean) => {
    setBusy(true)
    let allowed = false
    try {
      allowed = yes && (await askToNotify('setup'))
    } catch (error) {
      reportError(error, { where: 'setup reminders' })
    }
    // The phone's own answer is recorded where it is asked.
    if (!yes) track('Reminders Answered', { allowed: false, where: 'setup' })
    setChoice('care', on.care)
    setChoice('cover', on.cover)
    setChoice('prices', allowed && petrol && on.prices)
    void watchPrices(allowed && petrol && on.prices)
    offerAnswered()
    last = on
    setBusy(false)
    router.push('/setup/ready')
  }
  const row = (key: keyof typeof on, title: string, detail: string | null) => (
    <Row
      title={title}
      titleLines={2}
      detail={detail}
      end={
        <Toggle
          label={title}
          on={on[key]}
          onChange={(value) => setOn((before) => ({ ...before, [key]: value }))}
        />
      }
    />
  )
  return (
    <Step
      step="reminders"
      title={t('offer.title')}
      footer={
        <>
          <Button title={t('reminders.allow')} busy={busy} onPress={() => void next(true)} />
          <Button
            look="quiet"
            title={t('offer.no')}
            disabled={busy}
            onPress={() => void next(false)}
          />
        </>
      }
    >
      <Card className="py-1">
        <Rows>
          {row('care', t('reminders.care'), null)}
          {row('cover', t('reminders.cover'), null)}
          {petrol ? row('prices', t('reminders.prices'), t('reminders.pricesDetail')) : null}
        </Rows>
      </Card>
    </Step>
  )
}
