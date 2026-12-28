import { chargeCurveKw, chargeMinutes, formatRm, type Vehicle } from '@kete/shared'
import { Redirect, useRouter } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useWindowDimensions, View } from 'react-native'
import { claimedFor, useReference, useSummary } from '@/data'
import {
  type ChargingSession,
  chargedTo,
  setCharging,
  useCharging,
} from '@/features/charging/session'
import { leaveDraft } from '@/features/log/draft'
import { useThisPlugIn } from '@/features/useThisVehicle'
import { cancelNotice, notifyAt } from '@/lib/notify'
import { YELLOW } from '@/theme'
import {
  Button,
  Card,
  Chip,
  ChipScroll,
  FacePanel,
  Num,
  QuarterDial,
  RangeTicks,
  Say,
  Screen,
  Section,
  Text,
  TopBar,
  useToast,
} from '@/ui'

const NOTICE = 'charging'

export default function ChargingRoute() {
  const vehicle = useThisPlugIn()
  const session = useCharging()
  if (!vehicle?.battery_wh) return <Redirect href="/" />
  return session && session.vehicleId === vehicle.id ? (
    <Running vehicle={vehicle} battery={vehicle.battery_wh} session={session} />
  ) : (
    <Start vehicle={vehicle} battery={vehicle.battery_wh} />
  )
}

const POWERS = [7.4, 11, 22, 30, 60, 100, 120, 180]

function useSpan() {
  const { t } = useTranslation()
  return (minutes: number) =>
    minutes >= 60
      ? t('charging.hours', { hours: Math.floor(minutes / 60), minutes: minutes % 60 })
      : t('charging.minutes', { count: minutes })
}

function Start({ vehicle, battery }: { vehicle: Vehicle; battery: number }) {
  const { t } = useTranslation()
  const span = useSpan()
  const { reference } = useReference()
  const summary = useSummary(vehicle)
  const engine = useMemo(() => claimedFor(vehicle)?.engine, [vehicle])
  const [kw, setKw] = useState(60)
  const [soc, setSoc] = useState(() => ({
    from: Math.min(70, summary.battery?.percent ?? 25),
    to: 80,
  }))
  // A car takes no more than it was made to, whatever the charger offers.
  const limit = kw >= 25 ? (engine?.dc ?? kw) : (engine?.ac ?? kw)
  const real = Math.min(kw, limit)
  const minutes = chargeMinutes(soc.from, soc.to, battery, real, real >= 25)
  return (
    <Screen
      bar={<TopBar title={t('charging.title')} />}
      footer={
        <Button
          look="yellow"
          title={t('charging.start')}
          icon="lightning-fill"
          onPress={() =>
            setCharging({
              vehicleId: vehicle.id,
              startedAt: Date.now(),
              from: soc.from,
              target: soc.to,
              kw: real,
              priceSen: kw >= 25 ? reference.publicCharge.dcSen : reference.publicCharge.acSen,
            })
          }
        />
      }
    >
      <View className="gap-1 pt-2 pb-1">
        <Text variant="title" accessibilityRole="header">
          {t('charging.startTitle')}
        </Text>
        <Text tone="ink2">{t('charging.toTarget', { time: span(minutes), percent: soc.to })}</Text>
      </View>
      <Card className="pb-2">
        <RangeTicks
          from={soc.from}
          to={soc.to}
          labels={{ from: t('log.batteryFrom'), to: t('log.batteryTo') }}
          onChange={(from, to) => setSoc({ from, to })}
        />
      </Card>
      <Section title={t('charging.power')}>
        <ChipScroll>
          {POWERS.map((p) => (
            <Chip key={p} title={`${p} kW`} on={p === kw} onPress={() => setKw(p)} />
          ))}
        </ChipScroll>
      </Section>
      <Text variant="caption" tone="ink3" center>
        {t('charging.guess')}
      </Text>
    </Screen>
  )
}

function Running({
  vehicle,
  battery,
  session,
}: {
  vehicle: Vehicle
  battery: number
  session: ChargingSession
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const toast = useToast()
  const span = useSpan()
  const window = useWindowDimensions()
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5_000)
    return () => clearInterval(timer)
  }, [])
  const at = chargedTo(session, battery, now)
  const percent = Math.floor(at.percent)
  const ready = percent >= session.target
  const fast = session.kw >= 25
  const left = chargeMinutes(percent, session.target, battery, session.kw, fast)
  const spent = Math.round((at.wh / 1000) * session.priceSen)
  const size = Math.min(window.width - 60, 330)

  const tell = async () => {
    const ok = await notifyAt({
      id: NOTICE,
      at: now + left * 60_000,
      title: t('push.chargeReady', { percent: session.target }),
      body: t('push.chargeReadyBody', { plate: vehicle.plate }),
      url: `/charging?vehicle=${vehicle.id}`,
    })
    toast({
      title: ok ? t('charging.telling', { percent: session.target }) : t('reminders.refused'),
      icon: 'bell-ringing-fill',
    })
  }
  const unplug = () => {
    leaveDraft({
      kind: 'charge',
      vehicle_id: vehicle.id,
      at: session.startedAt,
      charge_place: fast ? 'dc' : 'ac',
      soc_from: session.from,
      soc_to: Math.max(session.from + 1, percent),
      minutes: Math.max(1, Math.round((now - session.startedAt) / 60_000)),
    })
    void cancelNotice(NOTICE)
    setCharging(null)
    router.replace('/log/charge')
  }
  const bars = 40
  return (
    <FacePanel face="malam" className="flex-1">
      <Screen
        face="malam"
        bar={<TopBar title={t('charging.title')} />}
        hero={
          <View className="px-[22px] pt-3 pb-4">
            <Text variant="label">
              {ready
                ? t('charging.ready', { percent: session.target })
                : t('charging.toTarget', { time: span(left), percent: session.target })}
            </Text>
            <Num variant="hero" value={String(percent)} unit="%" />
            <View className="items-end" style={{ marginTop: -46 }}>
              <QuarterDial
                value={at.percent / 100}
                size={size}
                ticks={50}
                long={25}
                marker={session.target / 100}
                labels={[
                  { at: 0.5, text: '50' },
                  { at: 0.97, text: '100' },
                ]}
              />
            </View>
          </View>
        }
        footer={
          <>
            {ready ? null : (
              <Button
                look="quiet"
                icon="bell-ringing-fill"
                title={t('charging.tell', { percent: session.target })}
                onPress={() => void tell()}
              />
            )}
            <Button look="yellow" title={t('charging.unplug')} onPress={unplug} />
          </>
        }
      >
        <Card className="gap-4">
          <View className="flex-row items-center justify-between">
            <Say variant="label">{t('charging.now', { kw: Math.round(at.kw) })}</Say>
            <Say variant="label">{t('charging.soFar', { amount: formatRm(spent) })}</Say>
          </View>
          {fast ? (
            <>
              <View className="h-[92px] flex-row items-end gap-[3px]">
                {Array.from({ length: bars }, (_, i) => {
                  const p = session.from + ((100 - session.from) * (i + 0.5)) / bars
                  return (
                    <View
                      // biome-ignore lint/suspicious/noArrayIndexKey: a place along the charge
                      key={i}
                      className="flex-1 rounded-full"
                      style={{
                        height: `${Math.max(6, (chargeCurveKw(p, session.kw) / session.kw) * 100)}%`,
                        backgroundColor: p <= at.percent ? YELLOW : 'rgba(128,136,146,0.35)',
                      }}
                    />
                  )
                })}
              </View>
              <View className="flex-row justify-between">
                <Text variant="scale" tone="ink2">{`${session.from}%`}</Text>
                <Text variant="scale" tone="ink2">
                  {t('charging.crawls')}
                </Text>
                <Text variant="scale" tone="ink2">
                  100%
                </Text>
              </View>
            </>
          ) : null}
        </Card>
        <Button
          look="quiet"
          size="md"
          title={t('charging.stop')}
          onPress={() => {
            void cancelNotice(NOTICE)
            setCharging(null)
          }}
        />
        <Text variant="caption" tone="ink3" center>
          {t('charging.guess')}
        </Text>
      </Screen>
    </FacePanel>
  )
}
