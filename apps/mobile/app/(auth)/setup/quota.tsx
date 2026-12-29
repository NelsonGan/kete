import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useActions, usePeople } from '@/data'
import { useLimits } from '@/features/quota/limits'
import { Step } from '@/features/setup/Step'
import { Button, Card, Radio, Row, Rows } from '@/ui'

/** Which BUDI95 quota is theirs. It belongs to the driver, so it is asked once for every vehicle. */
export default function SetupQuota() {
  const { t } = useTranslation()
  const router = useRouter()
  const { write } = useActions()
  const [me] = usePeople()
  const limits = useLimits()
  if (!me) return null
  const row = (title: string, on: boolean, change: Partial<typeof me>) => (
    <Row
      key={title}
      title={title}
      titleLines={2}
      selected={on}
      end={<Radio on={on} />}
      onPress={() => write({ table: 'person', put: { ...me, ...change } })}
    />
  )
  return (
    <Step
      step="quota"
      title={t('setup.quotaTitle')}
      detail={t('setup.quotaDetail')}
      footer={
        <Button
          title={t('next')}
          onPress={() => {
            // Leaving the usual one chosen is an answer too.
            write({ table: 'person', put: me })
            router.push('/setup/reminders')
          }}
        />
      }
    >
      <Card className="py-1">
        <Rows>
          {limits.map(({ ml, title }) =>
            row(title, me.budi && me.quota_ml === ml, { budi: true, quota_ml: ml }),
          )}
          {row(t('setup.noQuota'), !me.budi, { budi: false, quota_ml: null })}
        </Rows>
      </Card>
    </Step>
  )
}
