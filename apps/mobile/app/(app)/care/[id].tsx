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
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Keyboard, View } from 'react-native'
import { useKeyboardState } from 'react-native-keyboard-controller'
import { useActions, useSummary, useTable, useTablesNow, useVehicle } from '@/data'
import { CareCard } from '@/features/care/CareCard'
import { DateRow } from '@/features/log/DateSheet'
import { useWords } from '@/features/words'
import { shortDate, today } from '@/lib/dates'
import {
  Button,
  Card,
  Chip,
  ChipScroll,
  Field,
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

const KM = [1_000, 3_000, 5_000, 10_000, 20_000, 40_000, 100_000]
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
  const typing = useKeyboardState((keyboard) => keyboard.isVisible)
  const tablesNow = useTablesNow()
  // On top of the row as it is now. A figure still being typed is saved as the screen
  // closes, and must not undo the button that closed it.
  const set = (change: Partial<Reminder>) =>
    write({
      table: 'reminder',
      put: { ...(tablesNow().reminder[reminder.id] ?? reminder), ...change },
    })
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
      keyboard
      bar={<TopBar title={words.job(reminder.item, reminder.title)} />}
      footer={
        <Button
          title={t('care.done')}
          icon="check-bold"
          // Right above the number pad, this can only mean that they have finished typing.
          onPress={() => {
            Keyboard.dismiss()
            if (typing) return
            router.push({
              pathname: '/log/care',
              params: { vehicle: vehicle.id, item: reminder.item },
            })
          }}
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
      <Interval
        label={t('care.everyKm')}
        suffix="km"
        presets={KM}
        value={reminder.every_km}
        max={MAX_KM}
        needed={!reminder.every_months}
        onChange={(every_km) => set({ every_km })}
      />
      <Interval
        label={t('care.everyMonths')}
        presets={MONTHS}
        value={reminder.every_months}
        max={MAX_MONTHS}
        needed={!reminder.every_km}
        onChange={(every_months) => set({ every_months })}
      />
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

/** How often, typed or tapped. Empty leaves it out, as long as the other one is set. */
function Interval({
  label,
  suffix,
  presets,
  value,
  max,
  needed,
  onChange,
}: {
  label: string
  suffix?: string
  presets: readonly number[]
  value: number | null
  max: number
  needed: boolean
  onChange: (value: number | null) => void
}) {
  // Kept here until they finish, or 10,000 would be saved as 1, 10 and 100 on the way.
  const [typed, setTyped] = useState<string | null>(null)
  const pick = (next: number | null) => {
    setTyped(null)
    if (next !== value && !(next === null && needed)) onChange(next)
  }
  const finish = () => {
    if (typed !== null) pick(Math.min(max, Number(typed)) || null)
  }
  // Going back with the keyboard still up does not end the editing.
  const leaving = useRef(finish)
  leaving.current = finish
  useEffect(() => () => leaving.current(), [])
  // Android can put the keyboard away and leave the field focused.
  const typing = useKeyboardState((keyboard) => keyboard.isVisible)
  useEffect(() => {
    if (!typing) leaving.current()
  }, [typing])
  const shown = typed === null ? value : Number(typed) || null
  return (
    <View className="gap-2">
      <Field
        label={label}
        suffix={suffix}
        value={shown === null ? '' : formatKm(shown)}
        placeholder="–"
        onChangeText={(text) => setTyped(text.replace(/\D/g, ''))}
        onEndEditing={finish}
        keyboardType="number-pad"
        selectTextOnFocus
        maxLength={formatKm(max).length}
      />
      <ChipScroll>
        <Chip title="–" on={shown === null} onPress={() => pick(null)} />
        {presets.map((preset) => (
          <Chip
            key={preset}
            title={formatKm(preset)}
            on={shown === preset}
            onPress={() => pick(preset)}
          />
        ))}
      </ChipScroll>
    </View>
  )
}
