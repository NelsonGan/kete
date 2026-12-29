import { useRouter } from 'expo-router'
import { along } from '@/features/setup/steps'
import { AddVehicle } from '@/features/vehicle/AddVehicle'

export default function SetupVehicle() {
  const router = useRouter()
  return (
    <AddVehicle
      along={{ about: along('vehicle'), style: along('style') }}
      onDone={() => router.dismissTo('/setup/garage')}
    />
  )
}
