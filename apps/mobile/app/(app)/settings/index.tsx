import { useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { retryUploads, usePro, useSession, useTable, useUnsentMedia, useVehicles } from '@/data'
import { HelpSheet } from '@/features/HelpSheet'
import { entriesCsv } from '@/features/logbook/csv'
import { useWords } from '@/features/words'
import { useLanguage } from '@/i18n'
import { appVersion } from '@/lib/app'
import { today } from '@/lib/dates'
import { restartToApplyUpdate } from '@/lib/ota'
import { useOtaStatus } from '@/lib/ota-status'
import { proScreen } from '@/lib/pro'
import { shareText } from '@/lib/share'
import { useTheme } from '@/theme'
import { Button, Card, type IconName, Notice, Row, Rows, Screen, Section, Tile, TopBar } from '@/ui'

export default function Settings() {
  const { t } = useTranslation()
  const router = useRouter()
  const words = useWords()
  const { user } = useSession()
  const photos = useUnsentMedia()
  const { choice } = useTheme()
  const language = useLanguage()
  const pro = usePro()
  const ota = useOtaStatus()
  const entries = Object.values(useTable('entry'))
  const active = useVehicles()
  const sold = useVehicles({ archived: true })
  const [helping, setHelping] = useState(false)

  const exportAll = () => {
    if (!pro) {
      router.push(proScreen('export'))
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
    <Row
      start={<Tile icon={icon} />}
      title={title}
      titleLines={2}
      detail={detail}
      chevron
      onPress={onPress}
    />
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
        <Rows>
          {row('identification-badge-fill', t('settings.account'), user?.email ?? null, () =>
            router.push('/settings/account'),
          )}
          {row(
            'crown-simple-fill',
            t('settings.pro'),
            t(pro ? 'settings.proOn' : 'settings.proOff'),
            () => router.push(proScreen('settings')),
          )}
        </Rows>
      </Card>
      <Section title={t('garage.title')}>
        <Card className="py-1.5">
          <Rows>
            {row(
              'identification-card-fill',
              t('settings.drivers'),
              t('settings.driversDetail'),
              () => router.push('/settings/drivers'),
            )}
            {row('users-fill', t('settings.family'), t('settings.familyDetail'), () =>
              router.push('/settings/family'),
            )}
            {row('export-bold', t('settings.export'), t('settings.exportDetail'), exportAll)}
          </Rows>
        </Card>
      </Section>
      <Section title={t('settings.app')}>
        <Card className="py-1.5">
          <Rows>
            {row('gauge-fill', t('tracks.title'), t('tracks.detail'), () =>
              router.push('/settings/tracks'),
            )}
            {row('squares-four-fill', t('widgets.title'), t('widgets.detail'), () =>
              router.push('/settings/widgets'),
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
      </Section>
      <Section title={t('settings.support')}>
        <Card className="py-1.5">
          <Rows>
            {row('question-fill', t('settings.help'), t('settings.helpDetail'), () =>
              setHelping(true),
            )}
            {row(
              'info-fill',
              t('settings.about'),
              t('settings.version', { version: appVersion }),
              () => router.push('/settings/about'),
            )}
          </Rows>
        </Card>
      </Section>
      <HelpSheet open={helping} onClose={() => setHelping(false)} />
    </Screen>
  )
}
