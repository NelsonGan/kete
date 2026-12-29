import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useVehicles } from '@/data'
import { Step } from '@/features/setup/Step'
import { TrackPicker } from '@/features/tracks/TrackPicker'
import { Button } from '@/ui'

/** What the dash will show, and what is worth asking about next. */
export default function SetupTracks() {
  const { t } = useTranslation()
  const router = useRouter()
  const [first] = useVehicles()
  return (
    <Step
      step="tracks"
      title={t('setup.tracksTitle')}
      detail={t('setup.tracksDetail')}
      footer={
        <Button
          title={t('next')}
          disabled={!first}
          onPress={() =>
            first && router.push({ pathname: '/setup/known', params: { vehicle: first.id } })
          }
        />
      }
    >
      <TrackPicker />
    </Step>
  )
}
