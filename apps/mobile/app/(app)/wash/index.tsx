import {
  dateOf,
  daysBetween,
  type EntryOf,
  formatRmShort,
  type Vehicle,
  WASH_TYPES,
  type WashType,
  yearRange,
} from '@kete/shared'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useWindowDimensions, View } from 'react-native'
import { useEntries, useWeather, type WeatherDay } from '@/data'
import { useThisVehicle } from '@/features/useThisVehicle'
import { sayDateInline, today, weekdayShort } from '@/lib/dates'
import { useLocation } from '@/lib/location'
import { groupTile, type Role, useTheme } from '@/theme'
import {
  Button,
  Card,
  Dial,
  Icon,
  type IconName,
  MAX_WIDTH,
  Num,
  Row,
  Screen,
  Text,
  Ticks,
  Tile,
  TopBar,
  VehicleArt,
} from '@/ui'

export default function WashRoute() {
  const vehicle = useThisVehicle()
  return vehicle ? <Wash vehicle={vehicle} /> : <Screen bar={<TopBar />} />
}

const COLOURS: Record<WashType, Role> = {
  hand: 'wash',
  home: 'tick',
  jet: 'toll',
  snow: 'cover',
  machine: 'fuel',
  mobile: 'care',
  detailing: 'other',
}
const SKY: Record<WeatherDay['rain'], IconName> = {
  none: 'sun-fill',
  some: 'cloud-sun-fill',
  storm: 'cloud-rain-fill',
}

/** The next dry day, if the forecast knows one. */
function useDryDay() {
  const { position } = useLocation()
  const { data } = useWeather(position)
  const days = (data?.days ?? []).filter((d) => d.date >= today())
  return { days, dry: days.find((d) => d.rain === 'none')?.date ?? null }
}

function Wash({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const router = useRouter()
  const window = useWindowDimensions()
  const { color, scheme } = useTheme()
  const { state, ask } = useLocation()
  const { days, dry } = useDryDay()
  const washes = useEntries(vehicle.id).filter((e): e is EntryOf<'wash'> => e.kind === 'wash')
  const since = washes[0] ? daysBetween(dateOf(washes[0].at), today()) : null
  const [from] = yearRange(+today().slice(0, 4))
  const year = washes.filter((w) => w.at >= from)
  const spent = year.reduce((sum, w) => sum + w.amount_sen, 0)
  const byType = WASH_TYPES.map((type) => ({
    type,
    count: year.filter((w) => w.detail.type === type).length,
  }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count)
  const width = Math.min(window.width, MAX_WIDTH) - 36
  const now = days[0]
  const headline =
    dry === null
      ? t('wash.rainAll')
      : dry === today()
        ? t('wash.goToday')
        : t('wash.waitFor', { day: sayDateInline(dry) })
  const wet = days.find((d) => d.rain !== 'none')
  const why =
    dry === null
      ? t('wash.rainAllDetail')
      : now && now.rain !== 'none'
        ? t('wash.rainToday', { when: t(`wash.${now.when[0] ?? 'afternoon'}`) })
        : wet
          ? t('wash.rainSoon', { day: sayDateInline(wet.date) })
          : t('wash.dryNext')
  return (
    <Screen
      face="laut"
      bar={
        <TopBar
          title={t('wash.title')}
          action={{
            icon: 'plus-bold',
            label: t('log.washTitle'),
            onPress: () => router.push({ pathname: '/log/wash', params: { vehicle: vehicle.id } }),
          }}
        />
      }
      hero={
        <View className="px-[18px] pb-7">
          <View className="px-1 pt-3">
            <Text variant="label">{t(since === null ? 'wash.neverTitle' : 'wash.since')}</Text>
            {since === null ? null : (
              <Num
                variant="hero"
                value={String(since)}
                unit={t('wash.dayWord', { count: since })}
              />
            )}
          </View>
          <View className="items-center" style={{ marginTop: 4 }}>
            {/* Thirty days is a dirty car anywhere. */}
            <Dial value={Math.min(1, (since ?? 0) / 30)} width={width}>
              <VehicleArt
                vehicle={vehicle}
                foam={vehicle.kind === 'car'}
                width={width * 0.8}
                dark={scheme === 'dark'}
              />
            </Dial>
          </View>
        </View>
      }
    >
      {days.length ? (
        <Card className="gap-4">
          <View>
            <Text variant="label">{headline}</Text>
            <Text variant="support" tone="ink2">
              {why}
            </Text>
          </View>
          <View className="flex-row justify-between">
            {days.slice(0, 7).map((day) => {
              const on = day.date === dry
              const ink = on ? groupTile.wash.ink : day.rain === 'none' ? color.ink : color.ink3
              return (
                <View
                  key={day.date}
                  className="items-center gap-2 rounded-[16px] py-2.5"
                  style={{
                    flex: 1,
                    backgroundColor: on ? groupTile.wash.background : 'transparent',
                  }}
                >
                  <Icon name={SKY[day.rain]} size={26} color={ink} />
                  <Text variant="small" color={ink} maxFontSizeMultiplier={1.1}>
                    {weekdayShort(day.date)}
                  </Text>
                </View>
              )
            })}
          </View>
          <Text variant="caption" tone="ink3">
            {t('wash.forecast')}
          </Text>
        </Card>
      ) : state === 'ask' ? (
        <Card className="gap-3 pt-2.5">
          <Row
            start={<Tile icon="cloud-sun-fill" />}
            title={t('wash.askWeather')}
            detail={t('wash.askWeatherDetail')}
          />
          <Button look="quiet" size="md" title={t('nearby.use')} onPress={() => void ask()} />
        </Card>
      ) : null}
      {year.length ? (
        <Card className="gap-3.5">
          <View className="flex-row items-center justify-between">
            <Text variant="label">{t('wash.year', { count: year.length })}</Text>
            <Text variant="label">{formatRmShort(spent)}</Text>
          </View>
          <Ticks
            total={Math.max(14, year.length)}
            height={30}
            stroke={4}
            runs={byType.map((x) => ({ count: x.count, color: color[COLOURS[x.type]] }))}
          />
          <View className="flex-row flex-wrap gap-x-4 gap-y-1.5">
            {byType.map((x) => (
              <View key={x.type} className="flex-row items-center gap-1.5">
                <View
                  className="rounded-full"
                  style={{ width: 4, height: 16, backgroundColor: color[COLOURS[x.type]] }}
                />
                <Text variant="small">{`${t(`washes.${x.type}`)} ${x.count}`}</Text>
              </View>
            ))}
          </View>
        </Card>
      ) : null}
      <Card className="py-1.5">
        <Row
          start={<Tile group="wash" icon="shower-fill" />}
          title={t('wash.myself')}
          detail={t('wash.myselfDetail')}
          chevron
          onPress={() => router.push({ pathname: '/wash/home', params: { vehicle: vehicle.id } })}
        />
      </Card>
    </Screen>
  )
}
