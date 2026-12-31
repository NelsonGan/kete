import { useRouter } from 'expo-router'
import { along } from '@/features/setup/steps'
import { useSetupStep } from '@/features/setup/useSetupStep'
import { AddVehicle } from '@/features/vehicle/AddVehicle'
import { track } from '@/lib/analytics'

export default function SetupVehicle() {
  const router = useRouter()
  useSetupStep('vehicle')
  return (
    <AddVehicle
      along={{ about: along('vehicle'), style: along('style') }}
      onStyle={() => track('Setup Step', { step: 'style' })}
      onDone={() => router.dismissTo('/setup/garage')}
    />
  )
}
