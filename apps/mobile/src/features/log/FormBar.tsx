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
  // An entry stays in its garage: the people and photos it names are there.
  const fits = (v: Vehicle) =>
    (!only || only(v)) && (!existing || v.garage_id === existing.garage_id)
  return (
    <TopBar
      close
      center={<VehiclePicker vehicle={vehicle} onChange={setVehicle} only={fits} />}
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
          : { icon: 'camera-fill', label: t('quick.scan'), onPress: () => router.push('/scan') }
      }
    />
  )
}
