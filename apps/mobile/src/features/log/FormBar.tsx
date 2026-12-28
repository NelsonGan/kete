import type { Entry, Vehicle } from '@kete/shared'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useActions } from '@/data'
import { TopBar } from '@/ui'
import { VehiclePicker } from './parts'

/** The top of every form: out, whose it is, and either the camera or the bin. */
export function FormBar({
  vehicle,
  setVehicle,
  existing,
  only,
}: {
  vehicle: Vehicle
  setVehicle: (vehicle: Vehicle) => void
  existing: Entry | null
  only?: (vehicle: Vehicle) => boolean
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const { removeEntry } = useActions()
  return (
    <TopBar
      close
      center={<VehiclePicker vehicle={vehicle} onChange={setVehicle} only={only} />}
      action={
        existing
          ? {
              icon: 'trash-fill',
              label: t('log.deleteEntry'),
              onPress: () => {
                removeEntry(existing)
                // The receipt behind this form is for something that is gone.
                router.dismissTo('/logbook')
              },
            }
          : { icon: 'scan-bold', label: t('quick.scan'), onPress: () => router.push('/scan') }
      }
    />
  )
}
