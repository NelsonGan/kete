import type { Vehicle } from '@kete/shared'
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, View } from 'react-native'
import {
  useCurrentVehicle,
  useEntries,
  useGarages,
  useSummary,
  useSync,
  useSyncStatus,
  useVehicles,
} from '@/data'
import { useRefusal, useWrite } from '@/data/garage'
import { garageOf } from '@/data/replica'
import { CareCard } from '@/features/care/CareCard'
import {
  CoverCard,
  LastFillCard,
  LinkCard,
  MonthCard,
  OdometerCard,
  PriceCard,
} from '@/features/dash/cards'
import { DialPanel } from '@/features/dash/DialPanel'
import { FillAdviceNotice, ThirstNotice } from '@/features/insights/Insights'
import { VehicleSheet } from '@/features/log/parts'
import { GarageLoading } from '@/features/NoVehicle'
import { ParkedCard } from '@/features/park/ParkedCard'
import { useTracks } from '@/features/tracks/choices'
import { arrange } from '@/features/vehicle/arrange'
import { useWords } from '@/features/words'
import { monthName } from '@/lib/dates'
import { useOnline } from '@/lib/online'
import { proScreen } from '@/lib/pro'
import {
  Button,
  Dial,
  Icon,
  Notice,
  Plate,
  Press,
  Say,
  Screen,
  Text,
  TopBar,
  VehicleArt,
} from '@/ui'

/** How sure the line about fuel use is, by where the figure came from. */
const ECONOMY = {
  measured: 'dash.economy',
  estimated: 'dash.economyEstimate',
  claimed: 'dash.economyGuess',
  typical: 'dash.economyGuess',
} as const

export default function Dash() {
  const [vehicle, choose] = useCurrentVehicle()

  if (vehicle) return <VehicleDash key={vehicle.id} vehicle={vehicle} onChoose={choose} />
  return <NoVehicle />
}

/** Before there is anything to show: the same dial, empty, and one thing to do. */
function NoVehicle() {
  const { ready } = useSyncStatus()
  const { t } = useTranslation()
  const router = useRouter()
  return (
    <Screen
      face="kuning"
      tabs
      bar={<TopBar onBack={null} />}
      hero={
        <View className="items-center px-5 pb-8">
          <Dial needle={false} value={0} width={330}>
            <VehicleArt vehicle={{ body: 'hatch', paint: '#F4F4F2' }} width={264} />
          </Dial>
        </View>
      }
    >
      <Unsent />
      {!ready ? (
        <GarageLoading />
      ) : (
        <View className="gap-5 pt-2">
          <View className="gap-1.5">
            <Text variant="title">{t('garage.empty')}</Text>
          </View>
          <Button
            title={t('garage.addFirst')}
            icon="plus-bold"
            onPress={() => router.push('/vehicle/add')}
          />
        </View>
      )}
    </Screen>
  )
}

function Unsent() {
  const { t } = useTranslation()
  const { pending, queue, busy, sync, discard } = useRefusal()
  const garages = useGarages()
  const router = useRouter()
  const vehicles = useVehicles()
  const write = useWrite()
  const [choosing, choose] = useState(false)
  if (!pending) return null
  const car =
    pending.refused === 'vehicle_limit' && 'put' in pending && 'plate' in pending.put
      ? pending.put
      : null
  const garage = garages.find((g) => g.id === garageOf(pending))
  const canBuy = garage?.role === 'owner' && !garage.pro
  const refused = new Set(
    queue.flatMap((q) =>
      q.table === 'vehicle' && 'put' in q && (q.refused || !q.baseRev) ? [q.put.id] : [],
    ),
  )
  const others = vehicles.filter((v) => v.garage_id === car?.garage_id && !refused.has(v.id))
  const left = pending.refused === 'not_member'
  const count = queue.filter((q) => garageOf(q) === garageOf(pending)).length
  const confirmDiscard = () =>
    Alert.alert(
      t('sync.discard'),
      left
        ? t('sync.discardAll', { count })
        : car && !pending.baseRev
          ? t('sync.loseCar', { plate: car.plate })
          : t('sync.loseEdit'),
      [
        { text: t('cancel'), style: 'cancel' },
        { text: t('sync.discard'), style: 'destructive', onPress: discard },
      ],
    )
  return (
    <View className="gap-2">
      <Notice
        look="warn"
        icon="warning-circle-fill"
        title={t('sync.local')}
        detail={
          car
            ? t(canBuy ? 'sync.full' : 'sync.sharedFull', { plate: car.plate })
            : left
              ? t('sync.left', { count })
              : pending.refused === 'conflict'
                ? t('sync.gone')
                : t('sync.refused')
        }
      />
      {car ? (
        <>
          {canBuy ? (
            <Button size="md" title={t('pro.buy')} onPress={() => router.push(proScreen('dash'))} />
          ) : null}
          {others.length ? (
            <Button look="quiet" size="md" title={t('sync.archive')} onPress={() => choose(true)} />
          ) : null}
          <VehicleSheet
            open={choosing}
            onClose={() => choose(false)}
            vehicles={others}
            current={null}
            onPick={(v) =>
              Alert.alert(t('sync.archiveCar', { plate: v.plate }), t('vehicle.soldDetail'), [
                { text: t('cancel'), style: 'cancel' },
                {
                  text: t('sync.archive'),
                  onPress: () =>
                    write({ table: 'vehicle', put: { ...v, archived_at: Date.now() } }),
                },
              ])
            }
          />
        </>
      ) : null}
      <View className="flex-row gap-2">
        {!left ? (
          <Button
            className="flex-1"
            size="sm"
            look="quiet"
            title={t('retry')}
            busy={busy}
            onPress={() => void sync()}
          />
        ) : null}
        <Button
          className="flex-1"
          size="sm"
          look="line"
          title={t('sync.discard')}
          disabled={busy}
          onPress={confirmDiscard}
        />
      </View>
    </View>
  )
}

function VehicleDash({ vehicle, onChoose }: { vehicle: Vehicle; onChoose: (id: string) => void }) {
  const { t } = useTranslation()
  const router = useRouter()
  const vehicles = useVehicles()
  const entries = useEntries(vehicle.id)
  const summary = useSummary(vehicle)
  const sentence = useSentence(vehicle)
  const { waiting, failed, syncing } = useSyncStatus()
  const sync = useSync()
  const online = useOnline()
  const tracks = useTracks()
  const write = useWrite()
  const [switching, setSwitching] = useState(false)
  const pressing = summary.care.filter((c) => c.urgency !== 'later')
  const next = pressing[0] ?? summary.care[0]
  const spent = summary.month.costs.totalSen > 0
  return (
    <Screen
      face={vehicle.face}
      tabs
      bar={
        <TopBar
          start={
            <Press
              onPress={() =>
                vehicles.length > 1 ? setSwitching(true) : router.push(`/vehicle/${vehicle.id}`)
              }
              accessibilityLabel={`${vehicle.plate}, ${t('vehicle.switch')}`}
              className="h-12 flex-row items-center gap-2"
            >
              <Plate plate={vehicle.plate} ev={vehicle.ev_plate} align="center" />
              <Icon name="caret-down-bold" size={16} />
            </Press>
          }
          center={<View />}
          action={{
            icon: 'bell-fill',
            label: t('dash.alerts'),
            dot: pressing.length > 0,
            onPress: () => router.push('/care'),
          }}
        />
      }
      hero={<DialPanel vehicle={vehicle} />}
    >
      <View className="px-1 pt-1 pb-2">
        <Say>{sentence}</Say>
      </View>
      <Unsent />
      {!online && waiting > 0 ? (
        <Notice icon="cloud-slash-fill" title={t('waiting', { count: waiting })} />
      ) : failed && waiting > 0 ? (
        <Notice
          look="warn"
          icon="cloud-slash-fill"
          title={t('unsent', { count: waiting })}
          end={<Button size="sm" title={t('retry')} busy={syncing} onPress={() => void sync()} />}
        />
      ) : null}
      <ParkedCard vehicleId={vehicle.id} />
      <FillAdviceNotice vehicle={vehicle} />
      <ThirstNotice vehicle={vehicle} />
      {next && tracks.includes('care') ? (
        <CareCard status={next} vehicle={vehicle} onPress={() => router.push('/care')} />
      ) : null}
      {spent ? <MonthCard vehicle={vehicle} summary={summary} /> : null}
      <View className="flex-row gap-3">
        {tracks.includes('fuel') ? (
          <LastFillCard vehicle={vehicle} entries={entries} summary={summary} />
        ) : null}
        <OdometerCard vehicle={vehicle} summary={summary} />
      </View>
      {vehicle.power !== 'ev' && tracks.includes('prices') ? <PriceCard vehicle={vehicle} /> : null}
      {tracks.includes('cover') ? <CoverCard vehicle={vehicle} /> : null}
      {tracks.includes('wash') ? <LinkCard to="wash" /> : null}
      {tracks.includes('work') ? <LinkCard to="claims" /> : null}
      <VehicleSheet
        open={switching}
        onClose={() => setSwitching(false)}
        vehicles={vehicles}
        current={vehicle.id}
        onPick={(v) => onChoose(v.id)}
        onOrder={(ids) =>
          write(...arrange(vehicles, ids).map((put) => ({ table: 'vehicle' as const, put })))
        }
      />
    </Screen>
  )
}

/** How it is doing. What comes next is the card right below. */
function useSentence(vehicle: Vehicle): string {
  const { t } = useTranslation()
  const words = useWords()
  const entries = useEntries(vehicle.id)
  const summary = useSummary(vehicle)
  return useMemo(() => {
    const ev = vehicle.power === 'ev'
    if (!entries.some((e) => e.kind === (ev ? 'charge' : 'fuel'))) {
      return t(ev ? 'dash.firstCharge' : 'dash.firstFill')
    }
    const parts: string[] = []
    if (ev) {
      if (summary.battery) parts.push(t('dash.range', { km: summary.battery.rangeKm }))
      if (summary.month.senPerKm !== null) {
        parts.push(
          t('dash.monthCost', {
            month: monthName(summary.month.month),
            sen: summary.month.senPerKm.toFixed(1),
          }),
        )
      }
    } else {
      parts.push(
        t(ECONOMY[summary.kmPerL.from], {
          name: words.vehicle(vehicle),
          value: summary.kmPerL.value.toFixed(1),
          unit: 'km/L',
        }),
      )
    }
    return parts.join(' ')
  }, [vehicle, entries, summary, t, words])
}
