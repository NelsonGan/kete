import type { Vehicle } from '@kete/shared'
import { useRouter } from 'expo-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useCurrentVehicle, useSummary } from '@/data'
import { CareCard } from '@/features/care/CareCard'
import { CoverCard, PriceCard } from '@/features/dash/cards'
import { DialPanel } from '@/features/dash/DialPanel'
import { useSetupStep } from '@/features/setup/useSetupStep'
import { useTracks } from '@/features/tracks/choices'
import { useWords } from '@/features/words'
import { longDate } from '@/lib/dates'
import { Button, Plate, Screen, Text, TopBar } from '@/ui'

/** Their own dash with what they just said in it, before anything is asked for. */
export default function SetupReady() {
  const [vehicle] = useCurrentVehicle()
  useSetupStep('ready', Boolean(vehicle))
  return vehicle ? <Ready vehicle={vehicle} /> : <Screen bar={<TopBar />} />
}

/** Something to look at whose buttons lead nowhere yet, so a screen reader hears one sentence. */
function Preview({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View accessible={label !== ''} accessibilityLabel={label}>
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="gap-3"
      >
        {children}
      </View>
    </View>
  )
}

function Ready({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const router = useRouter()
  const words = useWords()
  const tracks = useTracks()
  const [next] = useSummary(vehicle).care
  const until = [vehicle.insurance_until, vehicle.road_tax_until]
    .filter((d) => d !== null)
    .sort()[0]
  const care = tracks.includes('care') ? next : undefined
  const cover = tracks.includes('cover') ? until : undefined
  const prices = tracks.includes('prices') && vehicle.power !== 'ev'
  const said = [
    ...(care ? [`${words.care(care)}, ${words.careDetail(care)}`] : []),
    ...(cover ? [`${t('dash.cover')}, ${longDate(cover)}`] : []),
    ...(prices ? [t('dash.price')] : []),
  ]
  return (
    <Screen
      face={vehicle.face}
      bar={<TopBar center={<Plate plate={vehicle.plate} ev={vehicle.ev_plate} align="center" />} />}
      // The dash itself, to look at. What its cards open is on the other side of signing in.
      hero={
        <Preview label={words.vehicle(vehicle)}>
          <DialPanel vehicle={vehicle} />
        </Preview>
      }
      footer={<Button title={t('signIn.save')} onPress={() => router.push('/sign-in')} />}
    >
      <Text variant="title" accessibilityRole="header" style={{ paddingHorizontal: 4 }}>
        {t('setup.ready', { name: words.vehicle(vehicle) })}
      </Text>
      <Preview label={said.join('. ')}>
        {care ? <CareCard status={care} vehicle={vehicle} onPress={() => undefined} /> : null}
        {cover ? <CoverCard vehicle={vehicle} /> : null}
        {prices ? <PriceCard vehicle={vehicle} /> : null}
      </Preview>
    </Screen>
  )
}
