import * as Linking from 'expo-linking'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert } from 'react-native'
import {
  retryUploads,
  usePro,
  useReference,
  useSession,
  useSyncStatus,
  useTable,
  useUnsentMedia,
  useVehicles,
} from '@/data'
import { HelpSheet } from '@/features/HelpSheet'
import { entriesCsv } from '@/features/logbook/csv'
import { PhotoConsentSheet, usePhotoConsent } from '@/features/scan/PhotoConsent'
import { useWords } from '@/features/words'
import { useLanguage } from '@/i18n'
import { appVersion } from '@/lib/app'
import { today } from '@/lib/dates'
import { env } from '@/lib/env'
import { restartToApplyUpdate } from '@/lib/ota'
import { useOtaStatus } from '@/lib/ota-status'
import { shareText } from '@/lib/share'
import { useTheme } from '@/theme'
import {
  Button,
  Card,
  Divider,
  FinePrint,
  Icon,
  type IconName,
  Notice,
  Row,
  Rows,
  Screen,
  Section,
  Tile,
  TopBar,
} from '@/ui'

export default function Settings() {
  const { t } = useTranslation()
  const router = useRouter()
  const words = useWords()
  const { user, signOut } = useSession()
  const photos = useUnsentMedia()
  const waiting = useSyncStatus().waiting + photos.waiting
  const { choice } = useTheme()
  const language = useLanguage()
  const pro = usePro()
  const ota = useOtaStatus()
  const entries = Object.values(useTable('entry'))
  const active = useVehicles()
  const sold = useVehicles({ archived: true })
  const [busy, setBusy] = useState(false)
  const [helping, setHelping] = useState(false)
  const [asking, setAsking] = useState(false)
  const [photosAllowed] = usePhotoConsent()
  const { reference } = useReference()

  const leave = async () => {
    setBusy(true)
    await signOut()
  }
  const askOut = () =>
    Alert.alert(
      t('settings.signOutTitle'),
      waiting > 0 ? t('settings.signOutWaiting', { count: waiting }) : t('settings.signOutDetail'),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('settings.signOut'),
          style: waiting > 0 ? 'destructive' : 'default',
          onPress: () => void leave(),
        },
      ],
    )
  const exportAll = () => {
    if (!pro) {
      router.push('/settings/pro')
      return
    }
    const vehicles = new Map([...active, ...sold].map((v) => [v.id, v]))
    void shareText(
      `kete-${today()}.csv`,
      entriesCsv(
        entries,
        vehicles,
        (e) => words.entry(e).title,
        (key) => t(`csv.${key}`),
      ),
      'text/csv',
    )
  }
  const row = (icon: IconName, title: string, detail: string | null, onPress: () => void) => (
    <Row start={<Tile icon={icon} />} title={title} detail={detail} chevron onPress={onPress} />
  )
  return (
    <Screen bar={<TopBar title={t('settings.title')} />} className="gap-4">
      {ota.phase === 'ready' ? (
        <Notice
          icon="arrows-clockwise-bold"
          title={t('settings.update')}
          end={<Button size="sm" title={t('settings.updateNow')} onPress={restartToApplyUpdate} />}
        />
      ) : null}
      {photos.stuck ? (
        <Notice
          look="warn"
          icon="warning-fill"
          title={t('settings.photosStuck', { count: photos.stuck })}
          end={<Button size="sm" title={t('retry')} onPress={retryUploads} />}
        />
      ) : null}
      <Card className="py-1.5">
        {row(
          'crown-simple-fill',
          t('settings.pro'),
          t(pro ? 'settings.proOn' : 'settings.proOff'),
          () => router.push('/settings/pro'),
        )}
      </Card>
      <Card className="py-1.5">
        <Rows>
          {row('identification-card-fill', t('settings.drivers'), t('settings.driversDetail'), () =>
            router.push('/settings/drivers'),
          )}
          {row('users-fill', t('settings.family'), t('settings.familyDetail'), () =>
            router.push('/settings/family'),
          )}
          {row('gauge-fill', t('tracks.title'), t('tracks.detail'), () =>
            router.push('/settings/tracks'),
          )}
          {row('bell-fill', t('settings.reminders'), null, () =>
            router.push('/settings/reminders'),
          )}
          {row(
            'sun-fill',
            t('settings.display'),
            `${t(`settings.languages.${language}`)} · ${t(`settings.looks.${choice}`)}`,
            () => router.push('/settings/display'),
          )}
        </Rows>
      </Card>
      <Card className="py-1.5">
        <Rows>
          {row('export-bold', t('settings.export'), t('settings.exportDetail'), exportAll)}
          {row('question-fill', t('settings.help'), t('settings.helpDetail'), () =>
            setHelping(true),
          )}
          {row(
            'scan-fill',
            t('settings.photos'),
            t(photosAllowed ? 'settings.photosOn' : 'settings.photosOff'),
            () => setAsking(true),
          )}
          {row(
            'lock-simple-fill',
            t('settings.privacy'),
            null,
            () => void Linking.openURL(`${env.apiUrl}/privacy`),
          )}
          {row(
            'file-text-fill',
            t('settings.terms'),
            null,
            () => void Linking.openURL(`${env.apiUrl}/terms`),
          )}
          {row(
            'info-fill',
            t('settings.version', { version: appVersion }),
            t(ota.phase === 'ready' ? 'settings.update' : 'settings.checkNow'),
            () => router.push('/settings/version'),
          )}
        </Rows>
      </Card>
      <Section title={t('settings.account')}>
        <Card className="py-1.5">
          <Rows>
            <Row start={<Tile icon="envelope-simple-fill" />} title={user?.email ?? ''} />
            <Row
              start={<Tile icon="sign-out-fill" />}
              title={t('settings.signOut')}
              onPress={busy ? undefined : askOut}
              end={busy ? <Icon name="clock-fill" size={18} tone="ink3" /> : null}
            />
            {row('trash-fill', t('settings.delete'), null, () => router.push('/settings/delete'))}
          </Rows>
        </Card>
      </Section>
      <Section title={t('settings.about')}>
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
      <PhotoConsentSheet open={asking} onClose={() => setAsking(false)} />
      <HelpSheet open={helping} onClose={() => setHelping(false)} />
    </Screen>
  )
}
