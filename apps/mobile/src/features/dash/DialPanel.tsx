import { formatLitres, type Vehicle } from '@kete/shared'
import { useRouter } from 'expo-router'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useWindowDimensions, View } from 'react-native'
import { useGauge } from '@/data'
import { useTheme } from '@/theme'
import { Dial, Icon, MAX_WIDTH, Num, Press, SpinArt, Text } from '@/ui'
import { gaugeLabels } from './gauge'

/**
 * The number that runs out first and how far the vehicle goes on what it burns, with the
 * driver's own vehicle parked in front of the dial.
 */
export function DialPanel({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const router = useRouter()
  const { scheme } = useTheme()
  const window = useWindowDimensions()
  const { gauge, summary } = useGauge(vehicle)
  const width = Math.min(window.width, MAX_WIDTH) - 36
  const labels = useMemo(() => gaugeLabels(gauge), [gauge])
  const said = {
    quota: () => ({
      label: t(vehicle.grade === 'diesel' ? 'dash.quotaDiesel' : 'dash.quota'),
      value: gauge.kind === 'quota' ? formatLitres(Math.round(gauge.leftMl / 1000) * 1000) : '',
      unit: 'L',
    }),
    battery: () => ({
      label: t('dash.battery'),
      value: gauge.kind === 'battery' ? String(gauge.percent) : '',
      unit: '%',
    }),
    range: () => ({
      label: t('dash.tank'),
      value: gauge.kind === 'range' ? String(gauge.km) : '',
      unit: 'km',
    }),
  }[gauge.kind]()
  const ev = vehicle.power === 'ev'
  const economy = ev ? summary.kmPerKwh : summary.kmPerL
  const use = {
    label: t(ev ? 'use.energyTitle' : 'use.fuelTitle'),
    guess: economy.from !== 'measured',
    value: economy.value.toFixed(1),
    unit: ev ? 'km/kWh' : 'km/L',
  }
  return (
    <View className="px-[18px] pb-7">
      <View className="flex-row gap-4 px-1 pt-3">
        <Press
          className="min-w-0 flex-1"
          disabled={gauge.kind !== 'quota'}
          onPress={() => router.push('/quota')}
          accessibilityLabel={`${said.label}, ${t('about')} ${said.value} ${said.unit}`}
        >
          <View className="flex-row items-center gap-1.5">
            <Text variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>
              {said.label}
            </Text>
            {gauge.kind === 'quota' ? <Icon name="caret-right-bold" size={15} tone="ink2" /> : null}
          </View>
          <Num variant="number" before="~" value={said.value} unit={said.unit} />
        </Press>
        <Press
          className="min-w-0 flex-1"
          onPress={() => router.push('/use')}
          accessibilityLabel={[use.label, use.guess && t('about'), use.value, use.unit]
            .filter(Boolean)
            .join(' ')}
        >
          <View className="flex-row items-center gap-1.5">
            <Text variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>
              {use.label}
            </Text>
            <Icon name="caret-right-bold" size={15} tone="ink2" />
          </View>
          <Num
            variant="number"
            before={use.guess ? '~' : undefined}
            value={use.value}
            unit={use.unit}
          />
        </Press>
      </View>
      <View className="items-center" style={{ marginTop: 6 }}>
        <Dial
          value={gauge.value}
          width={width}
          labels={labels}
          long={[0, 0.5, 1, ...labels.map((l) => l.at)]}
          // Every one of these is worked out, so it is said the way it is shown.
          spoken={`${said.label}, ${t('about')} ${said.value} ${said.unit}`}
        >
          <SpinArt vehicle={vehicle} width={width * 0.8} dark={scheme === 'dark'} />
        </Dial>
      </View>
    </View>
  )
}
