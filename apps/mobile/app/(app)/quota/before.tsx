import {
  budiPrice,
  formatLitres,
  formatRm,
  formatRmShort,
  marketPrice,
  quoteForLitres,
  type Vehicle,
} from '@kete/shared'
import { useRouter } from 'expo-router'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import {
  useCurrentVehicle,
  useDriver,
  usePriceWeek,
  useQuota,
  useSummary,
  useVehicles,
} from '@/data'
import { onDay } from '@/features/insights/fill'
import { leaveDraft } from '@/features/log/draft'
import { VehiclePicker } from '@/features/log/parts'
import { sayDateInline } from '@/lib/dates'
import { INK, useTheme, YELLOW } from '@/theme'
import { Button, Num, Press, Radio, Screen, Tag, Text, Ticks, TopBar } from '@/ui'

export default function BeforeRoute() {
  const [current] = useCurrentVehicle()
  const vehicles = useVehicles()
  const [picked, setPicked] = useState<string | null>(null)
  const burns = (v: Vehicle) => v.power !== 'ev'
  const vehicle =
    vehicles.find((v) => v.id === picked) ??
    (current && burns(current) ? current : vehicles.find(burns))
  if (!vehicle) return <Screen bar={<TopBar />} />
  return (
    <Before
      key={vehicle.id}
      vehicle={vehicle}
      bar={
        <TopBar
          center={
            <VehiclePicker vehicle={vehicle} only={burns} onChange={(v) => setPicked(v.id)} />
          }
        />
      }
    />
  )
}

/** What a full tank costs right now, and how much to ask for when the quota ends inside it. */
function Before({ vehicle, bar }: { vehicle: Vehicle; bar: ReactNode }) {
  const { t } = useTranslation()
  const router = useRouter()
  const { color } = useTheme()
  const summary = useSummary(vehicle)
  const week = usePriceWeek()
  const quota = useQuota(useDriver(vehicle))
  const grade = vehicle.grade ?? '95'
  const tank = vehicle.tank_ml ?? (vehicle.kind === 'car' ? 40_000 : 4_500)
  const inTank = summary.level?.leftMl ?? tank * 0.15
  const need = Math.max(1_000, Math.round((tank - inTank) / 10) * 10)
  const budi = budiPrice(week, grade)
  const market = marketPrice(week, grade, vehicle.region)
  const left = quota && budi !== null ? quota.leftMl : 0
  const input = { week, grade, region: vehicle.region, budiLeftMl: left }
  const full = quoteForLitres(need, input)
  /** Nothing worth queueing for. */
  const nearlyFull = tank - inTank < tank * 0.08
  const past = !nearlyFull && budi !== null && left > 0 && full.budi_ml < need
  // Whole ringgit below the line, because that is what gets said at the counter.
  const stopSen = budi === null ? 0 : Math.floor(((left / 1000) * budi) / 100) * 100
  const [stop, setStop] = useState(true)
  const saves = Math.round(((need - full.budi_ml) / 1000) * (market - (budi ?? market)))
  const ticks = 60
  const share = Math.max(0.24, Math.min(0.76, full.budi_ml / need))
  const go = (draft: { amount_sen?: number; litres_ml?: number; full: boolean }) => {
    leaveDraft({ kind: 'fuel', vehicle_id: vehicle.id, ...draft })
    router.push('/log/fuel')
  }
  const half = (dark: boolean, title: string, ml: number, price: number, sen: number) => (
    <View
      className="justify-between p-4"
      style={{
        minHeight: 168,
        flex: dark ? 1 - share : share,
        backgroundColor: dark ? (color.canvas === '#0D0F12' ? '#262B32' : INK) : YELLOW,
        borderTopLeftRadius: dark ? 6 : 26,
        borderBottomLeftRadius: dark ? 6 : 26,
        borderTopRightRadius: dark ? 26 : 6,
        borderBottomRightRadius: dark ? 26 : 6,
      }}
    >
      <Text variant="small" color={dark ? '#FFFFFF' : INK} numberOfLines={2}>
        {title}
      </Text>
      <View>
        <Num
          variant="heading"
          value={formatLitres(ml)}
          unit="L"
          color={dark ? '#FFFFFF' : INK}
          unitColor={dark ? '#FFFFFF' : INK}
        />
        <Text variant="caption" color={dark ? 'rgba(255,255,255,0.75)' : 'rgba(21,24,29,0.75)'}>
          {t('before.each', { price: formatRm(price) })}
        </Text>
        <Text variant="label" color={dark ? '#FFFFFF' : INK}>
          {formatRm(sen)}
        </Text>
      </View>
    </View>
  )
  const option = (
    on: boolean,
    title: string,
    detail: string,
    end: ReactNode,
    onPress: () => void,
  ) => (
    <Press
      feel="tick"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      className="flex-row items-center gap-3.5 rounded-card p-4"
      style={{
        backgroundColor: color.card,
        borderWidth: 2.5,
        borderColor: on ? color.ink : 'transparent',
      }}
    >
      <Radio on={on} />
      <View className="flex-1">
        <Text variant="label">{title}</Text>
        <Text variant="support" tone="ink2">
          {detail}
        </Text>
      </View>
      {end}
    </Press>
  )
  return (
    <Screen
      bar={bar}
      footer={
        nearlyFull ? null : past && stop ? (
          <Button
            title={t('before.stopAt', { litres: formatLitres(left) })}
            onPress={() => go({ amount_sen: stopSen, full: false })}
          />
        ) : (
          <Button
            title={t(past ? 'before.anyway' : 'before.full')}
            onPress={() => go({ litres_ml: need, full: true })}
          />
        )
      }
    >
      <View className="gap-1 pt-1 pb-1">
        <Text variant="title" accessibilityRole="header">
          {t(
            nearlyFull
              ? 'before.nearlyFull'
              : past
                ? 'before.past'
                : left > 0
                  ? 'before.fits'
                  : 'before.noQuota',
          )}
        </Text>
        <Text tone="ink2">
          {!nearlyFull && quota && budi !== null
            ? t('before.left', {
                litres: formatLitres(Math.round(left / 1000) * 1000),
                day: sayDateInline(quota.resetsOn),
              })
            : t('before.inTank', { litres: Math.round(inTank / 1000) })}
        </Text>
      </View>
      {past && budi !== null ? (
        <>
          <View className="gap-2">
            <View style={{ paddingLeft: `${share * 100 - 14}%` }}>
              <Text variant="small">{t('before.ends')}</Text>
            </View>
            <Ticks
              total={ticks}
              height={20}
              runs={[
                { count: Math.round(share * ticks), color: color.fuel },
                { count: ticks - Math.round(share * ticks), color: color.tick },
              ]}
            />
            <View className="flex-row gap-1">
              {half(
                false,
                t('quota.title'),
                full.budi_ml,
                budi,
                Math.round((full.budi_ml / 1000) * budi),
              )}
              {half(
                true,
                t('before.market'),
                need - full.budi_ml,
                market,
                Math.round(((need - full.budi_ml) / 1000) * market),
              )}
            </View>
          </View>
          <View className="gap-3 pt-2">
            {option(
              stop,
              t('before.stopAt', { litres: formatLitres(left) }),
              t('before.ask', {
                amount: formatRmShort(stopSen),
                day: quota ? onDay(t, quota.resetsOn) : '',
              }),
              <Tag
                light="green"
                icon={null}
                title={t('before.save', { amount: formatRm(saves) })}
              />,
              () => setStop(true),
            )}
            {option(
              !stop,
              t('before.anyway'),
              t('before.today', { litres: formatLitres(need) }),
              <Text variant="label">{formatRm(full.amount_sen)}</Text>,
              () => setStop(false),
            )}
          </View>
        </>
      ) : nearlyFull ? null : (
        <View className="items-center gap-1 rounded-card bg-card px-4 py-7">
          <Num variant="large" before="RM" value={(full.amount_sen / 100).toFixed(2)} />
          <Text tone="ink2">
            {`${formatLitres(need)} L, ${t('before.each', { price: formatRm(full.price_sen) })}`}
          </Text>
        </View>
      )}
    </Screen>
  )
}
