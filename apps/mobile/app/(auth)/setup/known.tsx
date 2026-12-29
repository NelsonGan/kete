import {
  addMonths,
  dailyKm,
  formatRm,
  type Reminder,
  rememberedAs,
  remindersOf,
  SERVICE,
  type Vehicle,
} from '@kete/shared'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useActions, useTable, useVehicle, useVehicles } from '@/data'
import { DateRow } from '@/features/log/DateSheet'
import { AmountSheet } from '@/features/log/Paid'
import { Step } from '@/features/setup/Step'
import { drawsOnQuota, remembered } from '@/features/setup/steps'
import { useTracks } from '@/features/tracks/choices'
import { useWords } from '@/features/words'
import { today } from '@/lib/dates'
import { Button, Card, Chip, ChipWrap, Icon, Row, Rows, Screen, Section, TopBar } from '@/ui'

export default function KnownRoute() {
  const { vehicle: id } = useLocalSearchParams<{ vehicle: string }>()
  const vehicle = useVehicle(id)
  return vehicle ? <Known key={id} vehicle={vehicle} /> : <Screen bar={<TopBar />} />
}

const DAILY = [10, 20, 35, 50, 80, 120]

/**
 * What an owner knows without going out to look. Each answer takes a guess off the
 * dash on the first day, and any of them can be left out.
 */
function Known({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const router = useRouter()
  const words = useWords()
  const { write } = useActions()
  const vehicles = useVehicles()
  const tracks = useTracks()
  const jobs = remembered(remindersOf(vehicle, Object.values(useTable('reminder'))))
  const [daily, setDaily] = useState(vehicle.daily_km)
  const [done, setDone] = useState<Record<string, string | null>>(() =>
    Object.fromEntries(jobs.map((job) => [job.id, job.last_on])),
  )
  const [insurance, setInsurance] = useState(vehicle.insurance_until)
  // Undefined until it is answered, and then it is taken to run out with the insurance.
  const [answered, setTax] = useState<string | null | undefined>(
    vehicle.road_tax_until === vehicle.insurance_until ? undefined : vehicle.road_tax_until,
  )
  const tax = answered === undefined ? insurance : answered
  const [rate, setRate] = useState(vehicle.claim_sen)
  const [asking, setAsking] = useState(false)

  const next = () => {
    const now = Date.now()
    const put: Vehicle = {
      ...vehicle,
      daily_km: daily,
      insurance_until: insurance,
      road_tax_until: tax,
      claim_sen: rate,
    }
    const context = {
      kmNow: vehicle.start_km || null,
      dailyKm: dailyKm(put, [], now).km,
      today: today(),
    }
    write(
      { table: 'vehicle', put },
      ...jobs.map((job) => ({
        table: 'reminder' as const,
        put: { ...job, ...rememberedAs(done[job.id] ?? null, context) } satisfies Reminder,
      })),
    )
    const after = vehicles[vehicles.findIndex((v) => v.id === vehicle.id) + 1]
    if (after) router.push({ pathname: '/setup/known', params: { vehicle: after.id } })
    else router.push(drawsOnQuota(vehicles) ? '/setup/quota' : '/setup/reminders')
  }
  return (
    <Step
      step="known"
      title={t('setup.knownTitle', { name: words.vehicle(vehicle) })}
      detail={t('setup.knownDetail')}
      footer={<Button title={t('next')} onPress={next} />}
    >
      <Section title={t('setup.daily')}>
        <ChipWrap>
          {DAILY.map((km) => (
            <Chip
              key={km}
              title={t('km', { km })}
              on={daily === km}
              onPress={() => setDaily(daily === km ? null : km)}
            />
          ))}
        </ChipWrap>
      </Section>
      {tracks.includes('care') && jobs.length ? (
        <Section title={t('care.lastDone')}>
          <Card className="py-1">
            <Rows>
              {jobs.map((job) => (
                <DateRow
                  key={job.id}
                  title={words.job(job.item)}
                  value={done[job.id] ?? null}
                  placeholder={t('setup.when')}
                  max={today()}
                  clear={t('care.notSure')}
                  // A service comes round in months, tyres and a battery in years.
                  quick={(job.item === SERVICE || job.item === 'engine_oil'
                    ? [0, 1, 3, 6, 12]
                    : [1, 6, 12, 24, 36]
                  ).map((m) => ({
                    title: m === 0 ? t('care.thisMonth') : t('care.monthsAgo', { count: m }),
                    date: addMonths(today(), -m),
                  }))}
                  onChange={(on) => setDone((before) => ({ ...before, [job.id]: on }))}
                />
              ))}
            </Rows>
          </Card>
        </Section>
      ) : null}
      {tracks.includes('cover') ? (
        <Section title={t('cover.title')}>
          <Card className="py-1">
            <Rows>
              <DateRow
                title={t('log.insurance')}
                value={insurance}
                placeholder={t('setup.until')}
                clear={t('care.notSure')}
                onChange={setInsurance}
              />
              <DateRow
                title={t('log.roadTax')}
                value={tax}
                placeholder={t('setup.until')}
                clear={t('care.notSure')}
                onChange={setTax}
              />
            </Rows>
          </Card>
        </Section>
      ) : null}
      {tracks.includes('work') ? (
        <Section title={t('claims.title')}>
          <Card className="py-1">
            <Row
              start={
                <View className="h-10 w-10 items-center justify-center rounded-full bg-inset">
                  <Icon name="coins-fill" size={21} />
                </View>
              }
              title={
                rate === null ? t('claims.addRate') : t('claims.rate', { rate: formatRm(rate) })
              }
              detail={t('claims.rateDetail')}
              chevron
              onPress={() => setAsking(true)}
            />
          </Card>
          <AmountSheet
            open={asking}
            onClose={() => setAsking(false)}
            value={rate ?? 0}
            onChange={(sen) => setRate(sen > 0 ? sen : null)}
            title={t('claims.rateDetail')}
            maxDigits={2}
          />
        </Section>
      ) : null}
    </Step>
  )
}
