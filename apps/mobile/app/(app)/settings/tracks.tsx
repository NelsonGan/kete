import { useTranslation } from 'react-i18next'
import { TrackPicker } from '@/features/tracks/TrackPicker'
import { Screen, Text, TopBar } from '@/ui'

export default function Tracks() {
  const { t } = useTranslation()
  return (
    <Screen bar={<TopBar title={t('tracks.title')} />}>
      <Text tone="ink2" style={{ paddingHorizontal: 4 }}>
        {t('tracks.detail')}
      </Text>
      <TrackPicker />
    </Screen>
  )
}
