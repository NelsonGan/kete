import { formatLitres, type Person, type Vehicle } from '@kete/shared'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useWindowDimensions, View } from 'react-native'
import {
  useCurrentVehicle,
  useEntries,
  useGauge,
  usePeople,
  useQuota,
  useSyncStatus,
  useVehicles,
} from '@/data'
import { GarageLoading } from '@/features/NoVehicle'
import { ArrangeSheet, canArrange } from '@/features/vehicle/ArrangeSheet'
import { useWords } from '@/features/words'
import { today } from '@/lib/dates'
import { useTheme } from '@/theme'
import {
  Avatar,
  BigTitle,
  Button,
  Card,
  Dial,
  Empty,
  FacePanel,
  type IconName,
  MAX_WIDTH,
  Plate,
  Press,
  Progress,
  RoundButton,
  Row,
  Rows,
  Screen,
  Section,
  Text,
  Tile,
  VehicleArt,
} from '@/ui'

/** Every vehicle on its own face, whose quota it is, and the tools that belong to all of them. */
export default function Garage() {
  const { t } = useTranslation()
  const router = useRouter()
  const { ready } = useSyncStatus()
  const vehicles = useVehicles()
  const sold = useVehicles({ archived: true })
  const people = usePeople().filter((p) => p.budi)
  const [current] = useCurrentVehicle()
  const [arranging, setArranging] = useState(false)
  const cars = vehicles.filter((v) => v.kind === 'car')
  const bikes = vehicles.filter((v) => v.kind === 'motorcycle')
  const quota = people.length > 0 && vehicles.some((v) => v.power !== 'ev')
  const year = +today().slice(0, 4)
  const logged = useEntries(current?.id ?? '').length >= 5
  // Small cards go in pairs: motorcycles, and the quota as the odd one out.
  const small = [
    ...bikes.map((v) => ({ key: v.id, vehicle: v })),
    ...(quota ? [{ key: 'quota', vehicle: null }] : []),
  ]
  const pairs = Array.from({ length: Math.ceil(small.length / 2) }, (_, i) =>
    small.slice(i * 2, i * 2 + 2),
  )
  const tools: { icon: IconName; title: string; detail: string; to: string }[] = [
    {
      icon: 'file-text-fill',
      title: t('garage.glovebox'),
      detail: t('garage.gloveboxDetail'),
      to: '/glovebox',
    },
    {
      icon: 'road-horizon-fill',
      title: t('garage.trip'),
      detail: t('garage.tripDetail'),
      to: '/trip',
    },
    ...(current
      ? [
          {
            icon: 'drop-fill' as const,
            title: t('wash.title'),
            detail: t('garage.washDetail'),
            to: '/wash',
          },
          {
            icon: 'briefcase-fill' as const,
            title: t('claims.title'),
            detail: t('garage.claimsDetail'),
            to: '/claims',
          },
        ]
      : []),
    {
      icon: 'calculator-fill',
      title: t('garage.tools'),
      detail: t('garage.toolsDetail'),
      to: '/tools',
    },
    // Nothing to look back on until something has been logged.
    ...(logged
      ? [
          {
            icon: 'star-fill' as const,
            title: t('garage.year', { year }),
            detail: t('garage.yearDetail'),
            to: '/year',
          },
        ]
      : []),
  ]
  return (
    <Screen
      tabs
      bar={
        <BigTitle
          end={
            <>
              <RoundButton
                icon="gear-six-fill"
                label={t('settings.title')}
                onPress={() => router.push('/settings')}
              />
              {ready && canArrange(vehicles) ? (
                <RoundButton
                  icon="arrows-down-up-bold"
                  label={t('garage.arrange')}
                  onPress={() => setArranging(true)}
                />
              ) : null}
              {ready ? (
                <RoundButton
                  icon="plus-bold"
                  label={t('vehicle.addTitle')}
                  onPress={() => router.push('/vehicle/add')}
                />
              ) : null}
            </>
          }
        >
          {t('garage.title')}
        </BigTitle>
      }
    >
      {!ready ? (
        <GarageLoading />
      ) : vehicles.length === 0 ? (
        <Empty icon="garage-fill" title={t('garage.empty')}>
          <Button title={t('garage.addFirst')} onPress={() => router.push('/vehicle/add')} />
        </Empty>
      ) : null}
      {cars.map((v) => (
        <CarCard key={v.id} vehicle={v} />
      ))}
      {pairs.map((pair) => (
        <View key={pair[0]?.key} className="flex-row gap-3">
          {pair.map(({ key, vehicle }) =>
            vehicle ? (
              <BikeCard key={key} vehicle={vehicle} />
            ) : (
              <QuotaCard key={key} people={people} />
            ),
          )}
          {pair.length === 1 && bikes.length > 0 ? <View className="flex-1" /> : null}
        </View>
      ))}
      <Card className="mt-1 py-1.5">
        <Rows>
          {tools.map((tool) => (
            <Row
              key={tool.to}
              start={<Tile icon={tool.icon} />}
              title={tool.title}
              detail={tool.detail}
              chevron
              onPress={() => router.push(tool.to as '/tools')}
            />
          ))}
        </Rows>
      </Card>
      {sold.length ? (
        <Section title={t('garage.sold')}>
          <Card className="py-1">
            <Rows>
              {sold.map((v) => (
                <Row
                  key={v.id}
                  title={<Plate plate={v.plate} ev={v.ev_plate} size="sm" />}
                  detail={v.model}
                  chevron
                  onPress={() => router.push(`/vehicle/${v.id}`)}
                />
              ))}
            </Rows>
          </Card>
        </Section>
      ) : null}
      <ArrangeSheet open={arranging} onClose={() => setArranging(false)} vehicles={vehicles} />
    </Screen>
  )
}

function CarCard({ vehicle }: { vehicle: Vehicle }) {
  const { scheme } = useTheme()
  const words = useWords()
  const router = useRouter()
  const window = useWindowDimensions()
  const [, choose] = useCurrentVehicle()
  const { gauge, summary } = useGauge(vehicle)
  const width = Math.min(260, (Math.min(window.width, MAX_WIDTH) - 40) * 0.68)
  return (
    <Press
      onPress={() => {
        choose(vehicle.id)
        router.push('/cost')
      }}
      accessibilityLabel={`${vehicle.plate}, ${words.vehicle(vehicle)}`}
    >
      <FacePanel
        face={vehicle.face}
        className="overflow-hidden rounded-[30px] p-4"
        style={{ minHeight: 196 }}
      >
        <Plate plate={vehicle.plate} ev={vehicle.ev_plate} />
        <View style={{ position: 'absolute', right: 6, bottom: 16 }}>
          <Dial value={gauge.value} width={width} ticks={52} animate={false}>
            <VehicleArt vehicle={vehicle} width={width * 0.92} dark={scheme === 'dark'} />
          </Dial>
        </View>
        <View className="flex-1 justify-end pt-20">
          <Text variant="label" numberOfLines={2} style={{ maxWidth: 104 }}>
            {words.vehicle(vehicle)}
          </Text>
          <Text variant="support" tone="ink2">
            {words.odometer(vehicle, summary) ?? ''}
          </Text>
        </View>
      </FacePanel>
    </Press>
  )
}

function BikeCard({ vehicle }: { vehicle: Vehicle }) {
  const { scheme } = useTheme()
  const words = useWords()
  const router = useRouter()
  const [, choose] = useCurrentVehicle()
  return (
    <Press
      className="flex-1"
      onPress={() => {
        choose(vehicle.id)
        router.push('/cost')
      }}
      accessibilityLabel={`${vehicle.plate}, ${words.vehicle(vehicle)}`}
    >
      <FacePanel
        face={vehicle.face}
        className="flex-1 justify-between rounded-card p-3.5"
        style={{ minHeight: 176 }}
      >
        <Plate plate={vehicle.plate} ev={vehicle.ev_plate} size="sm" stacked />
        <View className="items-center py-1">
          <VehicleArt vehicle={vehicle} width={134} dark={scheme === 'dark'} />
        </View>
        <Text variant="label" numberOfLines={1}>
          {words.vehicle(vehicle)}
        </Text>
      </FacePanel>
    </Press>
  )
}

function QuotaCard({ people }: { people: Person[] }) {
  const { t } = useTranslation()
  const router = useRouter()
  return (
    <Card
      className="flex-1 gap-3 p-4"
      onPress={() => router.push('/quota')}
      label={t('garage.quotaLeft')}
    >
      <Text variant="label">{t('garage.quotaLeft')}</Text>
      {people.slice(0, 3).map((person, i) => (
        <QuotaLine key={person.id} person={person} index={i} />
      ))}
    </Card>
  )
}

function QuotaLine({ person, index }: { person: Person; index: number }) {
  const quota = useQuota(person)
  if (!quota) return null
  return (
    <View className="flex-row items-center gap-3">
      <Avatar name={person.name} index={index} size={36} />
      <View className="flex-1">
        <Text variant="small">{`~${formatLitres(Math.round(quota.leftMl / 1000) * 1000)} L`}</Text>
        <Progress value={quota.quotaMl ? quota.leftMl / quota.quotaMl : 0} total={24} height={13} />
      </View>
    </View>
  )
}
