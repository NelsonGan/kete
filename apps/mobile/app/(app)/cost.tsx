import {
  costsBetween,
  distanceBetween,
  formatAmount,
  formatKm,
  formatRm,
  formatSen,
  shareTicks,
  type Vehicle,
  yearRange,
} from '@kete/shared'
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useWindowDimensions, View } from 'react-native'
import { useEntries, useGauge } from '@/data'
import { useNow } from '@/data/summary'
import { useThisVehicle } from '@/features/useThisVehicle'
import { today } from '@/lib/dates'
import { groupRole, useTheme } from '@/theme'
import {
  Card,
  Chip,
  ChipScroll,
  Dial,
  Divider,
  Empty,
  MAX_WIDTH,
  Num,
  Plate,
  Row,
  Rows,
  Screen,
  SpinArt,
  Text,
  Ticks,
  Tile,
  TopBar,
} from '@/ui'

export default function CostRoute() {
  const vehicle = useThisVehicle()
  return vehicle ? <Cost key={vehicle.id} vehicle={vehicle} /> : <Screen bar={<TopBar />} />
}

function Cost({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const router = useRouter()
  const { color, scheme } = useTheme()
  const window = useWindowDimensions()
  const now = useNow()
  const entries = useEntries(vehicle.id)
  const { gauge, summary } = useGauge(vehicle)
  const thisYear = +today().slice(0, 4)
  const years = useMemo(() => {
    const oldest = Math.min(
      ...entries.map((e) => +new Date(e.at + 28_800_000).toISOString().slice(0, 4)),
      thisYear,
    )
    return Array.from({ length: thisYear - oldest + 1 }, (_, i) => thisYear - i)
  }, [entries, thisYear])
  const [year, setYear] = useState(thisYear)
  const { costs, km } = useMemo(() => {
    const [from, to] = yearRange(year)
    // Distance counts from the first thing logged: nothing was written down before.
    const first = entries.at(-1)?.at ?? now
    return {
      costs: costsBetween(entries, from, to),
      km: distanceBetween(
        vehicle,
        summary.readings,
        Math.max(from, Math.min(first, vehicle.start_at)),
        Math.min(to, now),
      ),
    }
  }, [entries, summary.readings, vehicle, year, now])
  const senKm = km >= 50 ? costs.totalSen / km : null
  const ticks = shareTicks(
    costs.groups.map((g) => g.sen),
    60,
  )
  const width = Math.min(window.width, MAX_WIDTH) - 36
  const ev = vehicle.power === 'ev'
  return (
    <Screen
      face={vehicle.face}
      bar={
        <TopBar
          center={<Plate plate={vehicle.plate} ev={vehicle.ev_plate} align="center" />}
          action={{
            icon: 'pencil-simple-fill',
            label: t('edit'),
            onPress: () => router.push(`/vehicle/${vehicle.id}`),
          }}
        />
      }
      hero={
        <View className="items-center px-[18px] pb-7">
          <Dial value={gauge.value} width={width}>
            <SpinArt vehicle={vehicle} width={width * 0.8} dark={scheme === 'dark'} />
          </Dial>
        </View>
      }
    >
      {years.length > 1 ? (
        <ChipScroll>
          {years.map((y) => (
            <Chip key={y} title={String(y)} on={y === year} onPress={() => setYear(y)} />
          ))}
        </ChipScroll>
      ) : null}
      {costs.totalSen === 0 ? (
        <Empty icon="coins-fill" title={t('cost.title', { year })} detail={t('cost.empty')} />
      ) : (
        <Card>
          <View className="flex-row items-center justify-between">
            <Text variant="label">{t('cost.title', { year })}</Text>
            <Text variant="support" tone="ink2">
              {formatKm(km)} km
            </Text>
          </View>
          {senKm !== null ? (
            <View className="flex-row items-end gap-1.5">
              <Num variant="large" value={formatSen(senKm)} />
              <Text variant="fact" tone="ink3" style={{ paddingBottom: 9 }}>
                {t('cost.senKm')}
              </Text>
            </View>
          ) : null}
          <View className="pt-3 pb-3">
            <Ticks
              total={60}
              height={32}
              stroke={3.4}
              runs={costs.groups.map((g, i) => ({
                count: ticks[i] ?? 0,
                color: color[groupRole[g.group]],
              }))}
            />
          </View>
          {costs.groups.map((g) => (
            <View key={g.group} className="flex-row items-center gap-2.5 py-2">
              <View
                className="rounded-full"
                style={{ width: 4, height: 18, backgroundColor: color[groupRole[g.group]] }}
              />
              <Text tone="ink2" style={{ flex: 1 }} numberOfLines={1}>
                {t(`groups.${ev && g.group === 'fuel' ? 'charge' : g.group}`)}
              </Text>
              <Text variant="label">{formatAmount(g.sen)}</Text>
            </View>
          ))}
          <View className="pt-1.5">
            <Divider />
          </View>
          <View className="flex-row items-center justify-between pt-3.5">
            <Text variant="label">{t('cost.total')}</Text>
            <Text variant="label">{formatRm(costs.totalSen)}</Text>
          </View>
        </Card>
      )}
      <Card className="py-1.5">
        <Rows>
          <Row
            start={<Tile icon="chart-bar-fill" />}
            title={t('cost.months')}
            chevron
            onPress={() => router.push('/month')}
          />
          <Row
            start={<Tile icon={ev ? 'lightning-fill' : 'gauge-fill'} />}
            title={t(ev ? 'cost.useEv' : 'cost.use')}
            chevron
            onPress={() => router.push('/use')}
          />
          <Row
            start={<Tile icon="identification-badge-fill" />}
            title={t('cost.selling')}
            detail={t('cost.sellingDetail')}
            chevron
            onPress={() => router.push('/history')}
          />
        </Rows>
      </Card>
    </Screen>
  )
}
