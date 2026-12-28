import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useSync, useSyncStatus, useVehicles } from '@/data'
import { useOnline } from '@/lib/online'
import { Button, Empty, Loader, Notice, Screen, TopBar } from '@/ui'

/** A form with nothing to log for: no vehicle at all, or none that takes this. */
export function NoVehicle() {
  const { t } = useTranslation()
  const router = useRouter()
  const none = useVehicles().length === 0
  const { ready } = useSyncStatus()
  return (
    <Screen bar={<TopBar close />}>
      {!ready ? (
        <GarageLoading />
      ) : (
        <Empty
          icon="garage-fill"
          title={t(none ? 'garage.empty' : 'garage.noneFits')}
          detail={t('garage.emptyDetail')}
        >
          <Button title={t('garage.addFirst')} onPress={() => router.replace('/vehicle/add')} />
        </Empty>
      )}
    </Screen>
  )
}

export function GarageLoading() {
  const { t } = useTranslation()
  const { failed, syncing } = useSyncStatus()
  const online = useOnline()
  const sync = useSync()
  if (online && !failed)
    return (
      <View className="items-center py-12">
        <Loader label={t('loading')} />
      </View>
    )
  return (
    <View className="gap-3">
      <Notice look="warn" title={t('sync.failed')} />
      <Button title={t('retry')} busy={syncing} disabled={!online} onPress={() => void sync()} />
    </View>
  )
}
