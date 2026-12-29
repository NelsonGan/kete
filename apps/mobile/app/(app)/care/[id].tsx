import { careJobs } from '@kete/data'
import {
  addDays,
  addMonths,
  type CareStatus,
  formatKm,
  formatRmShort,
  MAX_KM,
  MAX_MONTHS,
  odometerRead,
  type Reminder,
  rememberedAs,
  SERVICE,
  type Vehicle,
} from '@kete/shared'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useActions, useSummary, useTable, useVehicle } from '@/data'
import { CareCard } from '@/features/care/CareCard'
import { EveryRow } from '@/features/care/EveryRow'
import { DateRow } from '@/features/log/DateSheet'
import { useWords } from '@/features/words'
import { shortDate, today } from '@/lib/dates'
import { Button, Card, Row, Rows, Screen, Section, Text, Toggle, TopBar, useLeave } from '@/ui'

export default function ReminderRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const reminder = useTable('reminder')[id]
  const vehicle = useVehicle(reminder?.vehicle_id)
  return reminder && vehicle ? (
    <Detail reminder={reminder} vehicle={vehicle} />
  ) : (
    <Screen bar={<TopBar />} />
  )
}

// One line of each beside the keypad, which takes everything else.
const KM = {
  car: [5_000, 10_000, 20_000, 40_000],
  motorcycle: [1_000, 3_000, 5_000, 10_000],
}
const MONTHS = [1, 3, 6, 12, 24, 36, 60]

function Detail({ reminder, vehicle }: { reminder: Reminder; vehicle: Vehicle }) {
  const { t } = useTranslation()
  const words = useWords()
  const router = useRouter()
  const leave = useLeave()
  const { write } = useActions()
  const { care, odo, daily, readings } = useSummary(vehicle)
  const status: CareStatus | undefined = care.find((c) => c.reminder.id === reminder.id)
  const [asking, setAsking] = useState(false)
  const set = (change: Partial<Reminder>) =>
    write({ table: 'reminder', put: { ...reminder, ...change } })
  // A date they remember, and where the odometer must have been about then.
  const doneOn = (on: string | null) =>
    set(
      rememberedAs(on, {
        kmNow: odometerRead(vehicle, readings) ? odo.km : null,
        dailyKm: daily.km,
        today: today(),
      }),
    )
  const job = careJobs.find(
    (j) => j.id === (reminder.item === SERVICE ? 'engine_oil' : reminder.item),
  )
  const price = (vehicle.kind === 'motorcycle' ? job?.motorcycle : job?.car)?.price
  const fromLog = status?.last.entryId
  return (
    <Screen
      bar={<TopBar title={words.job(reminder.item, reminder.title)} />}
      footer={
        <Button
          title={t('care.done')}
          icon="check-bold"
          onPress={() =>
            router.push({
              pathname: '/log/care',
              params: { vehicle: vehicle.id, item: reminder.item },
            })
          }
        />
      }
    >
      {status ? <CareCard status={status} vehicle={vehicle} onPress={() => undefined} /> : null}
      <Card className="py-1">
        <Rows>
          <Row
            title={t('care.remind')}
            end={
              <Toggle
                label={t('care.remind')}
                on={reminder.enabled}
                onChange={(enabled) => set({ enabled })}
              />
            }
          />
          <EveryRow
            title={t('care.everyKm')}
            unit="km"
            value={reminder.every_km}
            presets={KM[vehicle.kind]}
            max={MAX_KM}
            needed={!reminder.every_months}
            onChange={(every_km) => set({ every_km })}
          />
          <EveryRow
            title={t('care.everyMonths')}
            value={reminder.every_months}
            presets={MONTHS}
            max={MAX_MONTHS}
            needed={!reminder.every_km}
            onChange={(every_months) => set({ every_months })}
          />
        </Rows>
      </Card>
      <Section title={t('care.lastDone')}>
        <Card className="py-1">
          {fromLog && !asking ? (
            <Row
              title={shortDate(status.last.on)}
              detail={status.last.km !== null ? t('km', { km: formatKm(status.last.km) }) : null}
              chevron
              onPress={() => router.push({ pathname: '/entry/[id]', params: { id: fromLog } })}
            />
          ) : (
            <DateRow
              title={reminder.last_on ? t('care.lastDone') : t('care.guess')}
              value={reminder.last_on}
              placeholder={t('care.lastAsk')}
              max={today()}
              clear={t('care.notSure')}
              quick={[0, 1, 3, 6, 12].map((m) => ({
                title: m === 0 ? t('care.thisMonth') : t('care.monthsAgo', { count: m }),
                date: addMonths(today(), -m),
              }))}
              onChange={doneOn}
            />
          )}
        </Card>
        {fromLog && !asking ? (
          <Button look="quiet" size="sm" title={t('change')} onPress={() => setAsking(true)} />
        ) : null}
      </Section>
      {price ? (
        <Card className="py-1">
          <Row
            title={t('care.price')}
            end={
              <Text variant="label">{`${formatRmShort(price[0])} – ${formatRmShort(price[1])}`}</Text>
            }
          />
        </Card>
      ) : null}
      <View className="gap-2">
        {status && status.urgency !== 'later' ? (
          <Button
            look="quiet"
            size="md"
            icon="clock-fill"
            title={t('care.in', { days: t('days', { count: 7 }) })}
            onPress={() => {
              set({ snoozed_until: addDays(today(), 7) })
              leave()
            }}
          />
        ) : null}
        <Button
          look="quiet"
          size="md"
          title={t('care.stop')}
          onPress={() => {
            set({ enabled: false })
            leave()
          }}
        />
      </View>
    </Screen>
  )
}
