import { useTranslation } from 'react-i18next'
import { ActivityIndicator, Image, View } from 'react-native'
import { appVersion } from '@/lib/app'
import { checkForUpdate, restartToApplyUpdate } from '@/lib/ota'
import { useOtaStatus } from '@/lib/ota-status'
import { useTheme } from '@/theme'
import { Button, Card, type IconName, Row, Screen, Text, Tile, TopBar } from '@/ui'

const ICONS: Record<ReturnType<typeof useOtaStatus>['phase'], IconName> = {
  unavailable: 'cloud-slash-fill',
  idle: 'arrows-clockwise-bold',
  checking: 'arrows-clockwise-bold',
  downloading: 'arrows-clockwise-bold',
  upToDate: 'check-circle-fill',
  ready: 'check-circle-fill',
  failed: 'warning-circle-fill',
}

/**
 * What the app runs and where its next update stands. Updates still come by
 * themselves (`lib/ota.ts`); this shows them, and lets somebody ask now or restart
 * into one that is ready. RiceCal and Money2Time have the same page.
 */
export default function Version() {
  const { t } = useTranslation()
  const { color } = useTheme()
  const status = useOtaStatus()
  const { phase } = status
  return (
    <Screen
      bar={<TopBar title={t('settings.versionTitle')} />}
      footer={
        phase === 'ready' ? (
          <Button title={t('settings.updateNow')} onPress={restartToApplyUpdate} />
        ) : phase === 'unavailable' ? null : (
          <Button
            title={t('settings.checkNow')}
            busy={phase === 'checking' || phase === 'downloading'}
            onPress={() => void checkForUpdate(Date.now(), { manual: true })}
          />
        )
      }
    >
      <View className="items-center gap-1 pt-8 pb-6">
        <Image
          source={require('../../../assets/icons/icon.png')}
          accessible={false}
          style={{ width: 88, height: 88, borderRadius: 20 }}
        />
        <Text variant="heading" style={{ paddingTop: 12 }}>
          Kete
        </Text>
        <Text tone="ink2" selectable>
          {t('settings.version', { version: appVersion })}
        </Text>
      </View>
      <Card className="py-1.5">
        <Row
          start={<Tile icon={ICONS[phase]} />}
          title={t(`settings.updates.${phase}`)}
          titleLines={2}
          end={
            phase === 'downloading' ? (
              <Text variant="label" tone="ink2">{`${Math.round(status.progress * 100)}%`}</Text>
            ) : phase === 'checking' ? (
              <ActivityIndicator color={color.ink3} />
            ) : null
          }
        />
      </Card>
    </Screen>
  )
}
