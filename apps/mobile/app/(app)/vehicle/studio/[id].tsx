import { useLocalSearchParams } from 'expo-router'
import { useActions, useVehicle } from '@/data'
import { Studio } from '@/features/vehicle/studio/Studio'
import { haptic } from '@/lib/haptics'
import { Screen, TopBar, useLeave } from '@/ui'

export default function StudioRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const vehicle = useVehicle(id)
  const { write } = useActions()
  const leave = useLeave()
  if (!vehicle) return <Screen bar={<TopBar />} />
  return (
    <Studio
      key={vehicle.id}
      vehicle={vehicle}
      onSave={(coat) => {
        write({ table: 'vehicle', put: { ...vehicle, ...coat } })
        haptic.done()
        leave()
      }}
    />
  )
}
