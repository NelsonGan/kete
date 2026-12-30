import { formatRm, litrePrice, type Vehicle } from '@kete/shared'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useHasBudi, usePriceWeek, useReference, useSummary, useVehicles } from '@/data'
import { VehiclePicker } from '@/features/log/parts'
import { useThisVehicle } from '@/features/useThisVehicle'
import { useWords } from '@/features/words'
import { joinPhrases } from '@/lib/phrases'
import { Card, Chip, ChipWrap, Empty, Money, Row, Rows, Ruler, Screen, Text, TopBar } from '@/ui'

export default function DriveRoute() {
  const { t } = useTranslation()
  const first = useThisVehicle()
  const vehicles = useVehicles()
  const [picked, setPicked] = useState<string | null>(null)
  const vehicle = vehicles.find((v) => v.id === picked) ?? first
  if (!vehicle) {
    return (
      <Screen bar={<TopBar title={t('tools.drive')} />}>
        <Empty icon="garage-fill" title={t('garage.empty')} />
      </Screen>
    )
  }
  return <Drive vehicle={vehicle} onVehicle={(v) => setPicked(v.id)} />
}

function Drive({ vehicle, onVehicle }: { vehicle: Vehicle; onVehicle: (v: Vehicle) => void }) {
  const { t } = useTranslation()
  const words = useWords()
  const week = usePriceWeek()
  const { reference } = useReference()
  const summary = useSummary(vehicle)
  const [km, setKm] = useState(40)
  const ev = vehicle.power === 'ev'
  const economy = ev ? summary.kmPerKwh.value : summary.kmPerL.value
  const used = km / economy
  const grade = vehicle.grade ?? (vehicle.power === 'diesel' ? 'diesel' : '95')
  const { sen, marketSen } = litrePrice(week, grade, vehicle.region, useHasBudi(vehicle))
  const ways: { title: string; sen: number }[] = ev
    ? [
        { title: t('use.home'), sen: used * reference.home.flatSen },
        { title: t('use.slow'), sen: used * reference.publicCharge.acSen },
        { title: t('use.fast'), sen: used * reference.publicCharge.dcSen },
      ]
    : [
        ...(marketSen === null
          ? []
          : [{ title: t('prices.withBudi', { grade: t(`grades.${grade}`) }), sen: used * sen }]),
        {
          title: joinPhrases(t(`grades.${grade}`), t('before.market').toLowerCase()),
          sen: used * (marketSen ?? sen),
        },
      ]
  return (
    <Screen
      face={vehicle.face}
      bar={<TopBar center={<VehiclePicker vehicle={vehicle} onChange={onVehicle} />} />}
      hero={
        <View className="gap-1 px-[22px] pt-3 pb-9">
          <Text variant="label">{`${km} km`}</Text>
          <Money sen={ways[0]?.sen ?? 0} variant="hero" />
          <Text tone="ink2">
            {t('tools.economy', {
              name: words.vehicle(vehicle),
              value: economy.toFixed(1),
              unit: ev ? 'km/kWh' : 'km/L',
            })}
          </Text>
        </View>
      }
    >
      <Card className="gap-3 pb-4">
        <Text variant="label">{t('tools.distance')}</Text>
        <Ruler label={t('tools.distance')} value={km} min={1} max={1_000} onChange={setKm} />
        <ChipWrap>
          {[10, 40, 100, 350].map((x) => (
            <Chip key={x} look="inset" title={`${x} km`} on={km === x} onPress={() => setKm(x)} />
          ))}
        </ChipWrap>
      </Card>
      <Card className="py-1">
        <Rows>
          {ways.map((w) => (
            <Row
              key={w.title}
              title={w.title}
              end={<Text variant="label">{formatRm(w.sen)}</Text>}
            />
          ))}
        </Rows>
      </Card>
    </Screen>
  )
}
