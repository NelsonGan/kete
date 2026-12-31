import { type TrialLength, trialDates } from '@kete/shared'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { longDate } from '@/lib/dates'
import { INK, useTheme, YELLOW } from '@/theme'
import { Card, Icon, type IconName, Section, Text } from '@/ui'

const DOT = 40

/**
 * What happens after a trial is started, by its days. Only for a plan the store has said
 * this driver gets a trial on, with the price the store gave.
 */
export function TrialTimeline({ trial, price }: { trial: TrialLength; price: string }) {
  const { t } = useTranslation()
  const { color } = useTheme()
  // They stay the same while the screen is open, over midnight too.
  const [now] = useState(Date.now)
  const { endsOn, noticeOn } = trialDates(trial, now)
  const steps: { icon: IconName; title: string; detail: string }[] = [
    { icon: 'crown-simple-fill', title: t('today'), detail: t('trial.todayDetail') },
    ...(noticeOn
      ? [{ icon: 'bell-fill', title: longDate(noticeOn), detail: t('trial.noticeDetail') } as const]
      : []),
    { icon: 'coins-fill', title: longDate(endsOn), detail: t('trial.payDetail', { price }) },
  ]
  return (
    <View className="pt-4">
      <Section title={t('trial.title')}>
        <Card>
          {steps.map((step, i) => {
            const last = i === steps.length - 1
            return (
              <View key={step.icon} className="flex-row gap-3.5" accessible>
                <View className="items-center" style={{ width: DOT }}>
                  <View
                    className="items-center justify-center rounded-full"
                    style={{
                      width: DOT,
                      height: DOT,
                      backgroundColor: i === 0 ? YELLOW : color.inset,
                    }}
                  >
                    <Icon name={step.icon} size={20} color={i === 0 ? INK : color.ink} />
                  </View>
                  {last ? null : (
                    <View
                      className="w-[3px] flex-1"
                      style={{ backgroundColor: i === 0 ? YELLOW : color.fill }}
                    />
                  )}
                </View>
                <View className={last ? 'min-w-0 flex-1' : 'min-w-0 flex-1 pb-5'}>
                  <Text variant="label">{step.title}</Text>
                  <Text variant="support" tone="ink2">
                    {step.detail}
                  </Text>
                </View>
              </View>
            )
          })}
        </Card>
      </Section>
    </View>
  )
}
