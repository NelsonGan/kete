import * as Linking from 'expo-linking'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert } from 'react-native'
import {
  retryUploads,
  usePro,
  useSession,
  useSyncStatus,
  useTable,
  useUnsentMedia,
  useVehicles,
} from '@/data'
import { api } from '@/data/api'
import { entriesCsv } from '@/features/logbook/csv'
import { useWords } from '@/features/words'
import { chooseLanguage, LANGUAGES, useLanguage } from '@/i18n'
import { appVersion } from '@/lib/app'
import { today } from '@/lib/dates'
import { env } from '@/lib/env'
import { reportError } from '@/lib/errors'
import { restartToApplyUpdate } from '@/lib/ota'
import { useOtaStatus } from '@/lib/ota-status'
import { shareText } from '@/lib/share'
import { type ThemeChoice, useTheme } from '@/theme'
import {
  Button,
  Card,
  Icon,
  type IconName,
  Notice,
  Row,
  Rows,
  Screen,
  Section,
  Segmented,
  Tile,
  TopBar,
} from '@/ui'

const HELP = 'mailto:support@kete.my'

export default function Settings() {
  const { t } = useTranslation()
  const router = useRouter()
  const words = useWords()
  const { user, signOut } = useSession()
  const photos = useUnsentMedia()
  const waiting = useSyncStatus().waiting + photos.waiting
  const { choice, setChoice } = useTheme()
  const language = useLanguage()
  const pro = usePro()
  const ota = useOtaStatus()
  const entries = Object.values(useTable('entry'))
  const active = useVehicles()
  const sold = useVehicles({ archived: true })
  const [busy, setBusy] = useState(false)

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
  const pickLanguage = (next: (typeof LANGUAGES)[number]) => {
    chooseLanguage(next)
    api('/v1/account', { method: 'PATCH', json: { language: next } }).catch((error) =>
      reportError(error, { where: 'save language' }),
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
          {row('bell-fill', t('settings.reminders'), null, () =>
            router.push('/settings/reminders'),
          )}
        </Rows>
      </Card>
      <Section title={t('settings.language')}>
        <Segmented
          value={language}
          onChange={pickLanguage}
          options={LANGUAGES.map((l) => ({ value: l, title: t(`settings.languages.${l}`) }))}
        />
      </Section>
      <Section title={t('settings.look')}>
        <Segmented<ThemeChoice>
          value={choice}
          onChange={setChoice}
          options={[
            { value: 'system', title: t('settings.looks.system') },
            { value: 'light', title: t('settings.looks.light'), icon: 'sun-fill' },
            { value: 'dark', title: t('settings.looks.dark'), icon: 'moon-stars-fill' },
          ]}
        />
      </Section>
      <Card className="py-1.5">
        <Rows>
          {row('export-bold', t('settings.export'), t('settings.exportDetail'), exportAll)}
          {row('question-fill', t('settings.help'), null, () => void Linking.openURL(HELP))}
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
        <Card className="py-1.5">
          <Row
            start={<Tile icon="warning-circle-fill" />}
            title={t('settings.independent')}
            detail={t('settings.independentDetail')}
            detailLines={0}
          />
        </Card>
      </Section>
      <Section title={t('settings.sources')}>
        <Card className="py-1.5">
          <Rows>
            <Row
              start={<Tile icon="gas-pump-fill" />}
              title={t('settings.sourceRows.fuel')}
              detail={t('settings.sourceRows.fuelDetail')}
            />
            <Row
              start={<Tile icon="map-pin-fill" />}
              title={t('settings.sourceRows.map')}
              detail={t('settings.sourceRows.mapDetail')}
            />
            <Row
              start={<Tile icon="cloud-sun-fill" />}
              title={t('settings.sourceRows.weather')}
              detail={t('settings.sourceRows.weatherDetail')}
            />
          </Rows>
        </Card>
      </Section>
    </Screen>
  )
}
