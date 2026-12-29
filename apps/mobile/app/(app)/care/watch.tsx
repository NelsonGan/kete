import { careJobs } from '@kete/data'
import {
  formatKm,
  newId,
  notOn,
  type Reminder,
  remindersOf,
  SERVICE,
  type Vehicle,
} from '@kete/shared'
import { useTranslation } from 'react-i18next'
import { jobsFor, useActions, useTable } from '@/data'
import { jobIcon } from '@/features/care/CareCard'
import { useThisVehicle } from '@/features/useThisVehicle'
import { useWords } from '@/features/words'
import { Card, Row, Rows, Screen, Tile, Toggle, TopBar } from '@/ui'

export default function WatchRoute() {
  const vehicle = useThisVehicle()
  return vehicle ? <Watch vehicle={vehicle} /> : <Screen bar={<TopBar />} />
}

/** Everything there is to be reminded of, each with its usual interval and a switch. */
function Watch({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const words = useWords()
  const { write } = useActions()
  const all = Object.values(useTable('reminder'))
  const mine = remindersOf(vehicle, all)
  const none = notOn(vehicle, all)
  const jobs = [
    ...(vehicle.power === 'ev' || vehicle.kind === 'motorcycle' ? [] : [SERVICE]),
    ...jobsFor(vehicle).map((j) => j.id),
  ].filter((item) => !none.has(item))
  const usual = (item: string) => {
    if (item === SERVICE) return { km: 10_000, months: 6 }
    const job = careJobs.find((j) => j.id === item)
    const every = vehicle.kind === 'motorcycle' ? job?.motorcycle : job?.car
    return { km: every?.km ?? null, months: every?.months ?? null }
  }
  const rows = jobs
    .map((item) => {
      const reminder = mine.find((r) => r.item === item)
      return {
        item,
        reminder,
        every: reminder ? { km: reminder.every_km, months: reminder.every_months } : usual(item),
      }
    })
    .filter((r) => r.every.km || r.every.months)
  const toggle = (item: string, on: boolean, reminder: Reminder | undefined) => {
    const every = usual(item)
    write({
      table: 'reminder',
      put: reminder
        ? { ...reminder, enabled: on }
        : {
            id: newId(),
            garage_id: vehicle.garage_id,
            vehicle_id: vehicle.id,
            item,
            title: null,
            every_km: every.km,
            every_months: every.months,
            last_km: null,
            last_on: null,
            enabled: on,
            snoozed_until: null,
          },
    })
  }
  return (
    <Screen bar={<TopBar title={t('care.track')} />}>
      <Card className="py-1">
        <Rows>
          {rows.map(({ item, reminder, every }) => (
            <Row
              key={item}
              start={<Tile icon={jobIcon(item)} size={42} />}
              title={words.job(item)}
              detail={
                every.km && every.months
                  ? t('log.remindBoth', {
                      km: formatKm(every.km),
                      months: t('months', { count: every.months }),
                    })
                  : every.km
                    ? t('km', { km: formatKm(every.km) })
                    : t('months', { count: every.months ?? 0 })
              }
              end={
                <Toggle
                  label={words.job(item)}
                  on={reminder?.enabled ?? false}
                  onChange={(on) => toggle(item, on, reminder)}
                />
              }
            />
          ))}
        </Rows>
      </Card>
    </Screen>
  )
}
