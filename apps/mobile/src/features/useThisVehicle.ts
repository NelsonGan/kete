import type { Vehicle } from '@kete/shared'
import { useLocalSearchParams } from 'expo-router'
import { useCurrentVehicle, useVehicle, useVehicles } from '@/data'

/** The vehicle a screen is about: the one a notification named, or the one showing. */
export function useThisVehicle(): Vehicle | null {
  const { vehicle: id } = useLocalSearchParams<{ vehicle?: string }>()
  const named = useVehicle(id)
  const [current] = useCurrentVehicle()
  return named ?? current
}

/** The same, on a screen about charging: another car's plug if this one has none. */
export function useThisPlugIn(): Vehicle | null {
  const vehicle = useThisVehicle()
  const vehicles = useVehicles()
  return vehicle?.battery_wh ? vehicle : (vehicles.find((v) => v.battery_wh) ?? null)
}
