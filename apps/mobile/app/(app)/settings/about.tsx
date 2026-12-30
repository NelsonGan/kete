import * as Linking from 'expo-linking'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, Image, View } from 'react-native'
import { useReference } from '@/data'
import { StudioCard } from '@/features/StudioCard'
import { appVersion } from '@/lib/app'
import { env } from '@/lib/env'
import { checkForUpdate, restartToApplyUpdate } from '@/lib/ota'
import { useOtaStatus } from '@/lib/ota-status'
import { useTheme } from '@/theme'
import {
  Button,
  Card,
  Divider,
  FinePrint,
  type IconName,
  Row,
  Rows,
  Screen,
  Section,
  Text,
  Tile,
  TopBar,
} from '@/ui'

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
 * What the app is, who makes it and who does not, and where its figures come from.
 * It also shows what the app runs and where its next update stands. Updates still come
 * by themselves (`lib/ota.ts`); this shows them, and lets somebody ask now or restart
 * into one that is ready.
 */
export default function About() {
  const { t } = useTranslation()
  const { color } = useTheme()
  const status = useOtaStatus()
  const { phase } = status
  const { reference } = useReference()
  return (
    <Screen
      bar={<TopBar title={t('settings.about')} />}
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
      className="gap-4"
    >
      <View className="items-center gap-1 pt-4 pb-2">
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
      <Card className="py-1.5">
        <Rows>
          <Row
            start={<Tile icon="lock-simple-fill" />}
            title={t('settings.privacy')}
            chevron
            onPress={() => void Linking.openURL(`${env.apiUrl}/privacy`)}
          />
          <Row
            start={<Tile icon="file-text-fill" />}
            title={t('settings.terms')}
            chevron
            onPress={() => void Linking.openURL(`${env.apiUrl}/terms`)}
          />
        </Rows>
      </Card>
      <Section title={t('settings.sources.title')}>
        <Card className="gap-2.5 py-4">
          <FinePrint icon="info-fill" title={t('settings.independent')} />
          <Divider />
          <FinePrint
            icon="gas-pump-fill"
            title={t('settings.sources.fuel')}
            end={t('settings.sources.fuelFrom')}
            url="https://data.gov.my/data-catalogue/fuelprice"
          />
          <FinePrint
            icon="identification-card-fill"
            title={t('settings.sources.quota')}
            end="budimadani.gov.my"
            url={reference.links.budi}
          />
          <FinePrint
            icon="file-text-fill"
            title={t('settings.sources.roadTax')}
            end="jpj.gov.my"
            url="https://www.jpj.gov.my/"
          />
          <FinePrint
            icon="map-pin-fill"
            title={t('settings.sources.map')}
            end={t('settings.sources.mapFrom')}
            url="https://www.openstreetmap.org/copyright"
          />
          <FinePrint
            icon="cloud-sun-fill"
            title={t('settings.sources.weather')}
            end={t('settings.sources.weatherFrom')}
            url="https://www.met.gov.my/"
          />
        </Card>
      </Section>
      <StudioCard />
    </Screen>
  )
}
