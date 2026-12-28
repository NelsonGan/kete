import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useVehicles } from '@/data'
import { Button, Empty, Screen, TopBar } from '@/ui'

/** A form with nothing to log for: no vehicle at all, or none that takes this. */
export function NoVehicle() {
  const { t } = useTranslation()
  const router = useRouter()
  const none = useVehicles().length === 0
  return (
    <Screen bar={<TopBar close />}>
      <Empty
        icon="garage-fill"
        title={t(none ? 'garage.empty' : 'garage.noneFits')}
        detail={t('garage.emptyDetail')}
      >
        <Button title={t('garage.addFirst')} onPress={() => router.replace('/vehicle/add')} />
      </Empty>
    </Screen>
  )
}
