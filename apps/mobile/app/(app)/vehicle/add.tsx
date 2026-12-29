import { useRouter } from 'expo-router'
import { AddVehicle } from '@/features/vehicle/AddVehicle'

export default function AddVehicleRoute() {
  const router = useRouter()
  return <AddVehicle onDone={() => router.dismissTo('/')} />
}
