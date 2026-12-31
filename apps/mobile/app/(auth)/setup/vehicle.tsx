import { useRouter } from 'expo-router'
import { useState } from 'react'
import { along } from '@/features/setup/steps'
import { useSetupStep } from '@/features/setup/useSetupStep'
import { AddVehicle } from '@/features/vehicle/AddVehicle'

export default function SetupVehicle() {
  const router = useRouter()
  const [styling, setStyling] = useState(false)
  useSetupStep('vehicle')
  useSetupStep('style', styling)
  return (
    <AddVehicle
      along={{ about: along('vehicle'), style: along('style') }}
      onStyle={() => setStyling(true)}
      onDone={() => router.dismissTo('/setup/garage')}
    />
  )
}
