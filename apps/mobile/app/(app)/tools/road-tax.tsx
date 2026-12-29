import { formatKm, REGIONS, type Region, roadTaxSen, type VehicleKind } from '@kete/shared'
import * as Linking from 'expo-linking'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useCurrentVehicle, useReference } from '@/data'
import {
  Card,
  Chip,
  ChipScroll,
  ChipWrap,
  Money,
  Press,
  Ruler,
  Screen,
  Section,
  Segmented,
  Text,
  TopBar,
} from '@/ui'

const COMMON = {
  car: [998, 1_329, 1_496, 1_798, 1_998, 2_494],
  motorcycle: [110, 125, 150, 249, 399, 649],
}

export default function RoadTax() {
  const { t } = useTranslation()
  const { reference } = useReference()
  const [vehicle] = useCurrentVehicle()
  const [kind, setKind] = useState<VehicleKind>(vehicle?.kind ?? 'car')
  const [ev, setEv] = useState(vehicle?.power === 'ev')
  const [cc, setCc] = useState(vehicle?.cc ?? (vehicle?.kind === 'motorcycle' ? 150 : 1_496))
  const [kw, setKw] = useState(Math.round(vehicle?.motor_kw ?? 100))
  const [saloon, setSaloon] = useState(true)
  const [region, setRegion] = useState<Region>(vehicle?.region ?? 'peninsular')
  const tax = roadTaxSen(
    {
      kind,
      power: ev ? 'ev' : 'petrol',
      body: saloon ? 'sedan' : 'suv',
      saloon,
      cc,
      motor_kw: kw,
      region,
    },
    reference.roadTax,
  )
  return (
    <Screen
      face="malam"
      bar={<TopBar title={t('tools.roadTax')} />}
      hero={
        <View className="gap-1 px-[22px] pt-3 pb-9">
          <Text variant="label" tone="ink2">
            {ev ? `${kw} kW` : `${formatKm(cc)} cc`}
          </Text>
          <Money sen={tax ?? 0} variant="hero" />
          <Text variant="label">{t('pro.perYearWord')}</Text>
        </View>
      }
    >
      <Segmented
        value={kind}
        onChange={(next) => {
          setKind(next)
          setCc(next === 'car' ? 1_496 : 150)
          setKw(next === 'car' ? 100 : 6)
        }}
        options={[
          { value: 'car', title: t('vehicle.car') },
          { value: 'motorcycle', title: t('vehicle.motorcycle') },
        ]}
      />
      <Segmented
        value={ev ? 'ev' : 'fuel'}
        onChange={(v) => setEv(v === 'ev')}
        options={[
          { value: 'fuel', title: t('vehicle.engine') },
          { value: 'ev', title: t('vehicle.electric') },
        ]}
      />
      {ev ? (
        <Card className="gap-2 pb-4">
          <Text variant="label">{t('tools.motor')}</Text>
          <Ruler label={t('tools.motor')} value={kw} min={1} max={500} onChange={setKw} />
        </Card>
      ) : (
        <Card className="gap-3 pb-4">
          <Text variant="label">{t('tools.engine')}</Text>
          <Ruler
            label={t('tools.engine')}
            value={Math.round(cc / 10)}
            min={5}
            max={650}
            onChange={(v) => setCc(v * 10)}
            format={(v) => formatKm(v * 10)}
          />
          <ChipScroll>
            {COMMON[kind].map((x) => (
              <Chip
                key={x}
                look="inset"
                title={formatKm(x)}
                on={cc === x}
                onPress={() => setCc(x)}
              />
            ))}
          </ChipScroll>
        </Card>
      )}
      {kind === 'car' && !ev ? (
        <Segmented
          value={saloon ? 'saloon' : 'other'}
          onChange={(v) => setSaloon(v === 'saloon')}
          options={[
            { value: 'saloon', title: t('vehicle.saloon') },
            { value: 'other', title: t('vehicle.nonSaloon') },
          ]}
        />
      ) : null}
      <Section title={t('vehicle.region')}>
        <ChipWrap>
          {REGIONS.map((r) => (
            <Chip
              key={r}
              title={t(`regions.${r}`)}
              on={r === region}
              onPress={() => setRegion(r)}
            />
          ))}
        </ChipWrap>
      </Section>
      <Press
        accessibilityRole="link"
        hitSlop={10}
        onPress={() => void Linking.openURL('https://www.jpj.gov.my/')}
      >
        <Text variant="caption" tone="ink3" center style={{ textDecorationLine: 'underline' }}>
          {t('tools.estimate')}
        </Text>
      </Press>
    </Screen>
  )
}
