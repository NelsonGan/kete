import { careJobs } from '@kete/data'
import {
  dayCost,
  type EntryOf,
  formatAmount,
  formatRm,
  formatRmShort,
  formatSen,
  isCharge,
  isFill,
  litrePrice,
  remindersOf,
  roadTaxSen,
  type Vehicle,
} from '@kete/shared'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useEntries, useHasBudi, usePriceWeek, useReference, useSummary, useTable } from '@/data'
import { useThisVehicle } from '@/features/useThisVehicle'
import { groupRole, useTheme } from '@/theme'
import { Card, Money, Plate, Row, Rows, Ruler, Screen, Text, Ticks, Tile, TopBar } from '@/ui'

export default function DayRoute() {
  const vehicle = useThisVehicle()
  return vehicle ? <Day key={vehicle.id} vehicle={vehicle} /> : <Screen bar={<TopBar />} />
}

function Day({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const { color } = useTheme()
  const { reference } = useReference()
  const week = usePriceWeek()
  const hasBudi = useHasBudi(vehicle)
  const grade = vehicle.grade ?? (vehicle.power === 'diesel' ? 'diesel' : '95')
  const summary = useSummary(vehicle)
  const entries = useEntries(vehicle.id)
  const reminders = remindersOf(vehicle, Object.values(useTable('reminder')))
  const [km, setKm] = useState(() => Math.max(5, Math.min(400, Math.round(summary.daily.km))))
  const ev = vehicle.power === 'ev'

  // What this driver has been paying lately, or this week's price.
  const paid = ev ? entries.filter(isCharge).slice(0, 8) : entries.filter(isFill).slice(0, 8)
  const units = paid.reduce(
    (sum, e) =>
      sum +
      (e.kind === 'fuel' ? e.detail.litres_ml : e.kind === 'charge' ? e.detail.energy_wh : 0) /
        1000,
    0,
  )
  const perUnit =
    units > 0
      ? paid.reduce((sum, e) => sum + e.amount_sen, 0) / units
      : ev
        ? reference.home.flatSen
        : litrePrice(week, grade, vehicle.region, hasBudi).sen
  const perKm = perUnit / (ev ? summary.kmPerKwh.value : summary.kmPerL.value)
  const premium = entries.find(
    (e): e is EntryOf<'cover'> => e.kind === 'cover' && e.detail.type === 'insurance',
  )
  const tax = roadTaxSen(vehicle, reference.roadTax) ?? 0
  const day = dayCost({
    km,
    energySenPerKm: perKm,
    kind: vehicle.kind,
    reminders,
    jobs: careJobs,
    coverSen: tax + (premium?.amount_sen ?? 0),
    entries,
    now: Date.now(),
  })
  const sen = (group: string) => day.parts.find((p) => p.group === group)?.sen ?? 0
  // One tick is ten sen, until a day costs more than there is room for.
  const per = day.totalSen > 700 ? Math.ceil(day.totalSen / 70 / 10) * 10 : 10
  const total = Math.max(20, Math.ceil(day.totalSen / per))
  const amount = (group: string) => <Text variant="fact">{formatAmount(sen(group))}</Text>
  return (
    <Screen
      face={vehicle.face}
      bar={<TopBar center={<Plate plate={vehicle.plate} ev={vehicle.ev_plate} align="center" />} />}
      hero={
        <View className="gap-2 px-[22px] pt-3 pb-9">
          <Text variant="label">{t('day.title')}</Text>
          <Money sen={day.totalSen} variant="hero" />
          <Ticks
            total={total}
            height={38}
            runs={day.parts.map((p) => ({
              count: Math.round(p.sen / per),
              color: color[groupRole[p.group]],
            }))}
          />
          <Text variant="small" style={{ paddingTop: 4 }}>
            {t('day.perDay', { km, sen: formatSen(day.totalSen / km) })}
          </Text>
        </View>
      }
    >
      <Card className="gap-2 pb-4">
        <Text variant="label">{t('day.howFar')}</Text>
        <Ruler label={t('day.howFar')} value={km} min={5} max={400} onChange={setKm} />
      </Card>
      <Card className="py-1">
        <Rows>
          <Row
            start={<Tile group="fuel" icon={ev ? 'lightning-fill' : undefined} />}
            title={t(ev ? 'day.charge' : 'day.fuel')}
            detail={`${(km / (ev ? summary.kmPerKwh.value : summary.kmPerL.value)).toFixed(1)} ${ev ? 'kWh' : 'L'}`}
            end={amount('fuel')}
          />
          <Row
            start={<Tile group="care" />}
            title={t('day.parts')}
            detail={t('day.partsDetail')}
            end={amount('care')}
          />
          <Row
            start={<Tile group="cover" />}
            title={t('day.cover')}
            detail={
              premium
                ? t('day.coverDetail', {
                    tax: formatRmShort(tax),
                    insurance: formatRmShort(premium.amount_sen),
                  })
                : t('day.coverNone')
            }
            end={amount('cover')}
          />
          <Row
            start={<Tile group="toll" />}
            title={t('day.toll')}
            detail={t(vehicle.kind === 'motorcycle' ? 'day.tollFree' : 'day.tollUsual')}
            end={amount('toll')}
          />
        </Rows>
      </Card>
      {day.asideSen > 0 ? (
        <Card className="py-1.5">
          <Row
            start={<Tile icon="piggy-bank-fill" />}
            title={t('day.aside', { amount: formatRm(day.asideSen) })}
            detail={t('day.asideDetail')}
          />
        </Card>
      ) : null}
    </Screen>
  )
}
