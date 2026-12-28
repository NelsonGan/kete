import { careJobs } from '@kete/data'
import {
  addDays,
  addMonths,
  type CareStatus,
  formatKm,
  formatRmShort,
  type Reminder,
  SERVICE,
  type Vehicle,
} from '@kete/shared'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useActions, useSummary, useTable, useVehicle } from '@/data'
import { CareCard } from '@/features/care/CareCard'
import { DateRow } from '@/features/log/DateSheet'
import { useWords } from '@/features/words'
import { shortDate, today } from '@/lib/dates'
import {
  Button,
  Card,
  Chip,
  ChipScroll,
  Row,
  Screen,
  Section,
  Text,
  Toggle,
  TopBar,
  useLeave,
} from '@/ui'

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

const KM = [500, 1_000, 2_000, 3_000, 5_000, 7_500, 10_000, 15_000, 20_000, 40_000, 50_000, 100_000]
const MONTHS = [1, 2, 3, 6, 12, 18, 24, 36, 60]

function Detail({ reminder, vehicle }: { reminder: Reminder; vehicle: Vehicle }) {
  const { t } = useTranslation()
  const words = useWords()
  const router = useRouter()
  const leave = useLeave()
  const { write } = useActions()
  const { care, odo, daily } = useSummary(vehicle)
  const status: CareStatus | undefined = care.find((c) => c.reminder.id === reminder.id)
  const [asking, setAsking] = useState(false)
  const set = (change: Partial<Reminder>) =>
    write({ table: 'reminder', put: { ...reminder, ...change } })
  // A date they remember, and where the odometer must have been about then.
  const doneOn = (on: string | null) => {
    if (!on) return set({ last_on: null, last_km: null })
    const days = Math.max(0, Math.round((Date.parse(today()) - Date.parse(on)) / 86_400_000))
    set({ last_on: on, last_km: Math.max(0, Math.round(odo.km - days * daily.km)) })
  }
  const job = careJobs.find(
    (j) => j.id === (reminder.item === SERVICE ? 'engine_oil' : reminder.item),
  )
  const price = (vehicle.kind === 'motorcycle' ? job?.motorcycle : job?.car)?.price
  const fromLog = status?.last.entryId
  const chips = (list: number[], value: number | null) =>
    [...new Set(value === null ? list : [...list, value])].sort((a, b) => a - b)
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
      </Card>
      <Section title={t('care.everyKm')}>
        <ChipScroll>
          <Chip
            title="–"
            on={reminder.every_km === null}
            onPress={() => reminder.every_months && set({ every_km: null })}
          />
          {chips(KM, reminder.every_km).map((km) => (
            <Chip
              key={km}
              title={formatKm(km)}
              on={reminder.every_km === km}
              onPress={() => set({ every_km: km })}
            />
          ))}
        </ChipScroll>
      </Section>
      <Section title={t('care.everyMonths')}>
        <ChipScroll>
          <Chip
            title="–"
            on={reminder.every_months === null}
            onPress={() => reminder.every_km && set({ every_months: null })}
          />
          {chips(MONTHS, reminder.every_months).map((m) => (
            <Chip
              key={m}
              title={String(m)}
              on={reminder.every_months === m}
              onPress={() => set({ every_months: m })}
            />
          ))}
        </ChipScroll>
      </Section>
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
        ) : (
          <Text variant="caption" tone="ink2" style={{ paddingHorizontal: 4 }}>
            {t('care.lastAskDetail')}
          </Text>
        )}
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
