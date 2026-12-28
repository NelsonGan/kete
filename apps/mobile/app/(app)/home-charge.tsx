import {
  chargeCostSen,
  clockOf,
  dateOf,
  formatKwh,
  formatRm,
  formatSen,
  isPeak,
  monthOf,
  monthRange,
  planHomeCharge,
  startOfDate,
  type Vehicle,
} from '@kete/shared'
import { Redirect, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useWindowDimensions, View } from 'react-native'
import { useEntries, useReference, useSummary } from '@/data'
import { useNow } from '@/data/summary'
import { leaveDraft } from '@/features/log/draft'
import { useThisPlugIn } from '@/features/useThisVehicle'
import { sayClock } from '@/lib/dates'
import { notifyAt } from '@/lib/notify'
import { createJsonStore } from '@/lib/store'
import { useTheme } from '@/theme'
import {
  Button,
  Card,
  Chip,
  ChipScroll,
  Dial,
  MAX_WIDTH,
  Money,
  RangeTicks,
  Row,
  Rows,
  Screen,
  Section,
  Text,
  Tile,
  Toggle,
  TopBar,
  useToast,
  VehicleArt,
} from '@/ui'

interface HomeSetup {
  kw: number
  timeOfUse: boolean
}
const store = createJsonStore<HomeSetup>('kete-home-charger', (v) => ({
  kw: 7.4,
  timeOfUse: false,
  ...(v && typeof v === 'object' ? (v as Partial<HomeSetup>) : {}),
}))
const CHARGERS = [2.3, 3.6, 7.4, 11, 22]

export default function HomeChargeRoute() {
  const vehicle = useThisPlugIn()
  return vehicle?.battery_wh ? (
    <HomeCharge vehicle={vehicle} battery={vehicle.battery_wh} />
  ) : (
    <Redirect href="/" />
  )
}

function HomeCharge({ vehicle, battery }: { vehicle: Vehicle; battery: number }) {
  const { t } = useTranslation()
  const router = useRouter()
  const toast = useToast()
  const window = useWindowDimensions()
  const { scheme } = useTheme()
  const { reference } = useReference()
  const setup = store.useValue(vehicle.id)
  const now = useNow()
  const summary = useSummary(vehicle)
  const entries = useEntries(vehicle.id)
  const [soc, setSoc] = useState(() => {
    const from = Math.min(85, summary.battery?.percent ?? 40)
    return { from, to: Math.max(90, from + 5) }
  })
  const tariff = reference.home
  const plan = planHomeCharge({
    now,
    fromPercent: soc.from,
    toPercent: soc.to,
    batteryWh: battery,
    chargerKw: setup.kw,
    tariff,
    timeOfUse: setup.timeOfUse,
  })
  const waits = plan.startAt > now + 60_000
  const month = useMemo(() => {
    const [from, to] = monthRange(monthOf(now))
    const mine = entries.filter(
      (e) => e.kind === 'charge' && e.detail.place === 'home' && e.at >= from && e.at < to,
    )
    return {
      wh: mine.reduce((sum, e) => sum + (e.kind === 'charge' ? e.detail.energy_wh : 0), 0),
      sen: mine.reduce((sum, e) => sum + e.amount_sen, 0),
    }
  }, [entries, now])
  const hour = (h: number) => sayClock(startOfDate(dateOf(now)) + h * 3_600_000)
  const width = Math.min(window.width, MAX_WIDTH) - 36
  const { hour: nowHour } = clockOf(now)
  const remind = async () => {
    const ok = await notifyAt({
      id: `home:${vehicle.id}`,
      at: plan.startAt,
      title: t('push.chargeStart'),
      body: t('push.chargeStartBody', { plate: vehicle.plate }),
      url: `/home-charge?vehicle=${vehicle.id}`,
    })
    toast({
      title: ok ? t('home.reminding', { time: sayClock(plan.startAt) }) : t('reminders.refused'),
      icon: 'bell-fill',
    })
  }
  const log = () => {
    leaveDraft({
      kind: 'charge',
      vehicle_id: vehicle.id,
      charge_place: 'home',
      soc_from: soc.from,
      soc_to: soc.to,
      energy_wh: plan.energyWh,
      amount_sen: plan.costSen,
    })
    router.push('/log/charge')
  }
  return (
    <Screen
      face="malam"
      bar={<TopBar title={t('home.title')} />}
      hero={
        <View className="px-[18px] pb-7">
          <View className="px-1 pt-3">
            <Text variant="label">{t('home.fromTo', { from: soc.from, to: soc.to })}</Text>
            <Money sen={plan.costSen} variant="hero" />
          </View>
          <View className="items-center" style={{ marginTop: 4 }}>
            <Dial value={soc.to / 100} width={width} spoken={`${soc.to}%`}>
              <VehicleArt vehicle={vehicle} width={width * 0.8} dark={scheme === 'dark'} />
            </Dial>
          </View>
        </View>
      }
      footer={
        waits ? (
          <Button
            title={t('home.remind', { time: sayClock(plan.startAt) })}
            icon="bell-fill"
            onPress={() => void remind()}
          />
        ) : (
          <Button title={t('home.log')} onPress={log} />
        )
      }
    >
      <Card className="pb-2">
        <RangeTicks
          from={soc.from}
          to={soc.to}
          labels={{ from: t('log.batteryFrom'), to: t('log.batteryTo') }}
          onChange={(from, to) => setSoc({ from, to })}
        />
      </Card>
      <Card className="py-1">
        <Rows>
          <Row
            title={waits ? t('home.startAt', { time: sayClock(plan.startAt) }) : t('home.startNow')}
            detail={
              setup.timeOfUse
                ? t('home.rateUntil', {
                    sen: formatSen(
                      waits || !isPeak(now, tariff) ? tariff.offPeakSen : tariff.peakSen,
                    ),
                    time: hour(
                      nowHour >= tariff.peakFrom && nowHour < tariff.peakTo && !waits
                        ? tariff.peakTo
                        : tariff.peakFrom,
                    ),
                  })
                : t('home.rate', { sen: formatSen(tariff.flatSen) })
            }
          />
          <Row title={t('home.doneBy')} end={<Text variant="label">{sayClock(plan.endAt)}</Text>} />
          <Row
            title={<Text tone="ink2">{t('home.atFast')}</Text>}
            end={
              <Text variant="label">
                {formatRm(chargeCostSen(plan.storedWh, reference.publicCharge.dcSen))}
              </Text>
            }
          />
          <Row
            title={t('home.plan')}
            detail={t('home.planDetail', {
              from: hour(tariff.peakTo % 24),
              to: hour(tariff.peakFrom),
            })}
            detailLines={3}
            end={
              <Toggle
                label={t('home.plan')}
                on={setup.timeOfUse}
                onChange={(timeOfUse) => store.set(vehicle.id, { ...setup, timeOfUse })}
              />
            }
          />
        </Rows>
      </Card>
      <Section title={t('home.charger')}>
        <ChipScroll>
          {CHARGERS.map((kw) => (
            <Chip
              key={kw}
              title={kw === 2.3 ? t('home.socket') : `${kw} kW`}
              on={setup.kw === kw}
              onPress={() => store.set(vehicle.id, { ...setup, kw })}
            />
          ))}
        </ChipScroll>
      </Section>
      {month.wh > 0 ? (
        <Card className="py-1.5">
          <Row
            start={<Tile icon="receipt-fill" />}
            title={t('home.bill', { amount: formatRm(month.sen) })}
            titleLines={2}
            detail={t('home.billDetail', { kwh: formatKwh(month.wh, 0) })}
          />
        </Card>
      ) : null}
    </Screen>
  )
}
