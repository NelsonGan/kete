import type { Vehicle } from '@kete/shared'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useCurrentVehicle, useSummary } from '@/data'
import { CareCard } from '@/features/care/CareCard'
import { CoverCard, PriceCard } from '@/features/dash/cards'
import { DialPanel } from '@/features/dash/DialPanel'
import { useTracks } from '@/features/tracks/choices'
import { useWords } from '@/features/words'
import { Button, Plate, Screen, Text, TopBar } from '@/ui'

/** Their own dash with what they just said in it, before anything is asked for. */
export default function SetupReady() {
  const [vehicle] = useCurrentVehicle()
  return vehicle ? <Ready vehicle={vehicle} /> : <Screen bar={<TopBar />} />
}

function Ready({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const router = useRouter()
  const words = useWords()
  const tracks = useTracks()
  const [next] = useSummary(vehicle).care
  return (
    <Screen
      face={vehicle.face}
      bar={<TopBar center={<Plate plate={vehicle.plate} ev={vehicle.ev_plate} align="center" />} />}
      // The dash itself, to look at. What its cards open is on the other side of signing in.
      hero={
        <View pointerEvents="none">
          <DialPanel vehicle={vehicle} />
        </View>
      }
      footer={<Button title={t('signIn.save')} onPress={() => router.push('/sign-in')} />}
    >
      <Text variant="title" accessibilityRole="header" style={{ paddingHorizontal: 4 }}>
        {t('setup.ready', { name: words.vehicle(vehicle) })}
      </Text>
      <View pointerEvents="none" className="gap-3">
        {next && tracks.includes('care') ? (
          <CareCard status={next} vehicle={vehicle} onPress={() => undefined} />
        ) : null}
        {tracks.includes('cover') && (vehicle.insurance_until || vehicle.road_tax_until) ? (
          <CoverCard vehicle={vehicle} />
        ) : null}
        {tracks.includes('prices') && vehicle.power !== 'ev' ? (
          <PriceCard vehicle={vehicle} />
        ) : null}
      </View>
    </Screen>
  )
}
