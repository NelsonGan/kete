import { SERVICE, type Vehicle } from '@kete/shared'
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useCurrentVehicle, useEntries, useSummary, useSyncStatus, useVehicles } from '@/data'
import { CareCard } from '@/features/care/CareCard'
import { CoverCard, LastFillCard, LastWashCard, MonthCard, PriceCard } from '@/features/dash/cards'
import { DialPanel } from '@/features/dash/DialPanel'
import { FillAdviceNotice, ThirstNotice } from '@/features/insights/Insights'
import { VehicleSheet } from '@/features/log/parts'
import { ParkedCard } from '@/features/park/ParkedCard'
import { useWords } from '@/features/words'
import { monthName } from '@/lib/dates'
import { useOnline } from '@/lib/online'
import {
  Button,
  Dial,
  Icon,
  Loader,
  Notice,
  Plate,
  Press,
  Say,
  Screen,
  Text,
  TopBar,
  VehicleArt,
} from '@/ui'

export default function Dash() {
  const [vehicle, choose] = useCurrentVehicle()
  const { ready } = useSyncStatus()
  const online = useOnline()
  if (vehicle) return <VehicleDash key={vehicle.id} vehicle={vehicle} onChoose={choose} />
  return <NoVehicle waiting={!ready && online} />
}

/** Before there is anything to show: the same dial, empty, and one thing to do. */
function NoVehicle({ waiting }: { waiting: boolean }) {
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
      {waiting ? (
        <View className="items-center py-12">
          <Loader label={t('loading')} />
        </View>
      ) : (
        <View className="gap-5 pt-2">
          <View className="gap-1.5">
            <Text variant="title">{t('garage.empty')}</Text>
            <Text tone="ink2">{t('garage.emptyDetail')}</Text>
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

function VehicleDash({ vehicle, onChoose }: { vehicle: Vehicle; onChoose: (id: string) => void }) {
  const { t } = useTranslation()
  const router = useRouter()
  const vehicles = useVehicles()
  const entries = useEntries(vehicle.id)
  const summary = useSummary(vehicle)
  const sentence = useSentence(vehicle)
  const { waiting } = useSyncStatus()
  const online = useOnline()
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
      {!online && waiting > 0 ? (
        <Notice icon="cloud-slash-fill" title={t('waiting', { count: waiting })} />
      ) : null}
      <ParkedCard vehicleId={vehicle.id} />
      <FillAdviceNotice vehicle={vehicle} />
      <ThirstNotice vehicle={vehicle} />
      {next ? (
        <CareCard status={next} vehicle={vehicle} onPress={() => router.push('/care')} />
      ) : null}
      {spent ? <MonthCard summary={summary} /> : null}
      <View className="flex-row gap-3">
        <LastFillCard vehicle={vehicle} entries={entries} summary={summary} />
        <LastWashCard entries={entries} />
      </View>
      {vehicle.power === 'ev' ? null : <PriceCard vehicle={vehicle} />}
      <CoverCard vehicle={vehicle} />
      <VehicleSheet
        open={switching}
        onClose={() => setSwitching(false)}
        vehicles={vehicles}
        current={vehicle.id}
        onPick={(v) => onChoose(v.id)}
      />
    </Screen>
  )
}

/** One or two sentences: how it is doing, and what comes next. */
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
        t(summary.kmPerL.from === 'measured' ? 'dash.economy' : 'dash.economyGuess', {
          name: words.vehicle(vehicle),
          value: summary.kmPerL.value.toFixed(1),
          unit: 'km/L',
        }),
      )
    }
    const due = summary.care[0]
    if (due) {
      parts.push(
        t(due.daysLeft < 0 ? 'dash.serviceLate' : 'dash.serviceDue', {
          job: due.reminder.item === SERVICE ? words.job(SERVICE) : words.care(due),
          when: words.inDays(due.daysLeft),
        }),
      )
    }
    return parts.join(' ')
  }, [vehicle, entries, summary, t, words])
}
