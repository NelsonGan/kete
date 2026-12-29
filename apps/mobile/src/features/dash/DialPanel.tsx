import { dateOf, formatLitres, type Vehicle } from '@kete/shared'
import { useRouter } from 'expo-router'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useWindowDimensions, View } from 'react-native'
import { useGauge } from '@/data'
import { sayDate } from '@/lib/dates'
import { useTheme } from '@/theme'
import { Dial, Icon, MAX_WIDTH, Num, Press, SpinArt, Text } from '@/ui'
import { gaugeLabels } from './gauge'

/** The number that runs out first, with the driver's own vehicle parked in front of the dial. */
export function DialPanel({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const router = useRouter()
  const { scheme } = useTheme()
  const window = useWindowDimensions()
  const { gauge } = useGauge(vehicle)
  const width = Math.min(window.width, MAX_WIDTH) - 36
  const labels = useMemo(() => gaugeLabels(gauge), [gauge])
  const said = {
    quota: () => ({
      label: t(vehicle.grade === 'diesel' ? 'dash.quotaDiesel' : 'dash.quota'),
      rest: t('dash.until'),
      value: gauge.kind === 'quota' ? formatLitres(Math.round(gauge.leftMl / 1000) * 1000) : '',
      unit: 'L',
    }),
    battery: () => ({
      label: t('dash.battery'),
      rest:
        gauge.kind === 'battery' && gauge.since
          ? t('dash.batterySince', { day: sayDate(dateOf(gauge.since)) })
          : t('dash.batteryFull'),
      value: gauge.kind === 'battery' ? String(gauge.percent) : '',
      unit: '%',
    }),
    range: () => ({
      label: t('dash.tank'),
      rest: t('about'),
      value: gauge.kind === 'range' ? String(gauge.km) : '',
      unit: 'km',
    }),
  }[gauge.kind]()
  return (
    <View className="px-[18px] pb-7">
      <Press
        className="px-1 pt-3"
        disabled={gauge.kind !== 'quota'}
        onPress={() => router.push('/quota')}
        accessibilityLabel={`${said.label}, ${t('about')} ${said.value} ${said.unit}`}
      >
        <View className="flex-row items-center gap-1.5">
          <Text variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>
            {said.label}
            <Text variant="body" tone="ink2" style={{ fontSize: 17 }}>
              {' '}
              {said.rest}
            </Text>
          </Text>
          {gauge.kind === 'quota' ? <Icon name="caret-right-bold" size={15} tone="ink2" /> : null}
        </View>
        <Num variant="hero" value={said.value} unit={said.unit} style={{ marginTop: -4 }} />
      </Press>
      <View className="items-center" style={{ marginTop: -14 }}>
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
