import type { Vehicle } from '@kete/shared'
import { useLocalSearchParams } from 'expo-router'
import { useCurrentVehicle, useVehicle } from '@/data'

/** The vehicle a screen is about: the one a notification named, or the one showing. */
export function useThisVehicle(): Vehicle | null {
  const { vehicle: id } = useLocalSearchParams<{ vehicle?: string }>()
  const named = useVehicle(id)
  const [current] = useCurrentVehicle()
  return named ?? current
}
