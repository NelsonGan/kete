import { BODIES, type Body, customise } from '@kete/shared'
import { useLocalSearchParams } from 'expo-router'
import { useActions, useVehicle } from '@/data'
import { Studio } from '@/features/vehicle/studio/Studio'
import { haptic } from '@/lib/haptics'
import { Screen, TopBar, useLeave } from '@/ui'

export default function StudioRoute() {
  // Another model may be chosen on the screen before and not saved yet. It is that one to dress.
  const { id, look, body } = useLocalSearchParams<{ id: string; look?: string; body?: string }>()
  const vehicle = useVehicle(id)
  const { write } = useActions()
  const leave = useLeave()
  if (!vehicle) return <Screen bar={<TopBar />} />
  return (
    <Studio
      key={vehicle.id}
      vehicle={{
        ...vehicle,
        look: typeof look === 'string' ? look || null : vehicle.look,
        body: BODIES.includes(body as Body) ? (body as Body) : vehicle.body,
      }}
      onSave={({ paint, custom }) => {
        write({
          table: 'vehicle',
          put: {
            ...vehicle,
            ...(paint ? { paint } : {}),
            ...(custom ? { custom: customise(vehicle.custom, custom) } : {}),
          },
        })
        haptic.done()
        leave()
      }}
    />
  )
}
