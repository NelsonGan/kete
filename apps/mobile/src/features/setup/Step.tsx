import type { ReactNode } from 'react'
import { View } from 'react-native'
import { Progress, Screen, Text, TopBar } from '@/ui'
import { along, type SetupStep } from './steps'
import { useSetupStep } from './useSetupStep'

/** One question of the setup: how far along it is, what is asked, and the answers. */
export function Step({
  step,
  title,
  detail,
  footer,
  children,
}: {
  step: SetupStep
  title: string
  detail?: string
  footer: ReactNode
  children: ReactNode
}) {
  useSetupStep(step)
  return (
    <Screen
      className="gap-4"
      footer={footer}
      bar={
        <TopBar
          center={
            <View style={{ width: 118 }}>
              <Progress value={along(step)} total={20} height={15} />
            </View>
          }
        />
      }
    >
      <View className="gap-1.5 pt-1.5">
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
        {detail ? <Text tone="ink2">{detail}</Text> : null}
      </View>
      {children}
    </Screen>
  )
}
