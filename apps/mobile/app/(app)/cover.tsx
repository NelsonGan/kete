import {
  coverState,
  daysBetween,
  type EntryOf,
  formatKm,
  formatRm,
  formatRmShort,
  nextNcd,
  premiumAfterNcd,
  roadTaxSen,
  startOfDate,
  type Vehicle,
} from '@kete/shared'
import * as Linking from 'expo-linking'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Platform, View } from 'react-native'
import { useActions, useEntries, useReference } from '@/data'
import { DateRow } from '@/features/log/DateSheet'
import { useThisVehicle } from '@/features/useThisVehicle'
import { longDate, monthName, shortDate, today } from '@/lib/dates'
import { notifyAt } from '@/lib/notify'
import { useTheme } from '@/theme'
import {
  Button,
  Card,
  Chip,
  ChipWrap,
  Num,
  Row,
  Rows,
  Screen,
  Section,
  Stairs,
  Text,
  Ticks,
  TopBar,
  useToast,
} from '@/ui'

export default function CoverRoute() {
  const vehicle = useThisVehicle()
  if (!vehicle) return <Screen bar={<TopBar />} />
  return vehicle.insurance_until || vehicle.road_tax_until ? (
    <Cover vehicle={vehicle} />
  ) : (
    <SetDates vehicle={vehicle} />
  )
}

/** Asked once, on one screen, and road tax follows insurance unless told otherwise. */
function SetDates({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const { write } = useActions()
  const [insurance, setInsurance] = useState<string | null>(null)
  const [tax, setTax] = useState<string | null>(null)
  const save = () =>
    write({
      table: 'vehicle',
      put: { ...vehicle, insurance_until: insurance, road_tax_until: tax ?? insurance },
    })
  return (
    <Screen
      bar={<TopBar title={t('cover.title')} />}
      footer={<Button title={t('save')} disabled={!insurance && !tax} onPress={save} />}
    >
      <View className="gap-2 pt-2 pb-2">
        <Text variant="title" accessibilityRole="header">
          {t('cover.setTitle')}
        </Text>
        <Text tone="ink2">{t('cover.setDetail')}</Text>
      </View>
      <Card className="py-1">
        <Rows>
          <DateRow
            title={t('log.insurance')}
            value={insurance}
            placeholder={t('cover.noDate')}
            onChange={setInsurance}
          />
          <DateRow
            title={t('log.roadTax')}
            value={tax ?? insurance}
            placeholder={t('cover.noDate')}
            onChange={setTax}
          />
        </Rows>
      </Card>
    </Screen>
  )
}

const TICKS = 70

function Cover({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const router = useRouter()
  const toast = useToast()
  const { color } = useTheme()
  const { write } = useActions()
  const { reference } = useReference()
  const now = today()
  const last = useEntries(vehicle.id).find(
    (e): e is EntryOf<'cover'> => e.kind === 'cover' && e.detail.type === 'insurance',
  )
  const dates = [vehicle.insurance_until, vehicle.road_tax_until].filter((d) => d !== null)
  const until = [...dates].sort()[0] ?? now
  const state = coverState(until, now, reference.renewEarlyMonths)
  const steps = reference.ncd[vehicle.kind].filter((s) => s > 0)
  const ncd = vehicle.ncd_percent
  const next = ncd === null ? null : nextNcd(reference.ncd[vehicle.kind], ncd)
  const top = steps.at(-1) ?? 55
  const tax = roadTaxSen(vehicle, reference.roadTax)
  const premium =
    last && ncd !== null && next !== null ? premiumAfterNcd(last.amount_sen, ncd, next) : null

  // One tick a day, for as long as there are few enough days to draw one each.
  const span = Math.max(1, Math.min(365, state.daysLeft))
  const wait = Math.max(0, daysBetween(now, state.renewFrom))
  const total = Math.min(TICKS, Math.max(14, span))
  const grey = Math.round((Math.min(wait, span) / span) * total)
  const canSoon = !state.canRenew && state.daysLeft > 0

  const remind = async () => {
    const ok = await notifyAt(
      {
        id: `cover:${vehicle.id}`,
        at: startOfDate(state.renewFrom) + 10 * 3_600_000,
        title: t('push.coverRenew', { plate: vehicle.plate }),
        body: t('push.coverRenewBody', { what: t('log.insurance'), date: longDate(until) }),
        url: `/cover?vehicle=${vehicle.id}`,
      },
      'cover',
    )
    toast(
      ok
        ? {
            title: t('cover.reminding', { date: shortDate(state.renewFrom) }),
            icon: 'bell-ringing-fill',
          }
        : { title: t('reminders.refused'), icon: 'bell-fill' },
    )
  }
  const renew = (type: 'insurance' | 'road_tax') =>
    router.push({ pathname: '/log/cover', params: { vehicle: vehicle.id, type } })
  const number = (n: number) => (
    <View className="h-11 w-11 items-center justify-center rounded-full bg-inset">
      <Text variant="label">{String(n)}</Text>
    </View>
  )
  return (
    <Screen
      bar={<TopBar title={t('cover.title')} />}
      footer={
        canSoon ? (
          <Button
            title={t('cover.remindOn', { date: longDate(state.renewFrom).replace(/ \d{4}$/, '') })}
            onPress={() => void remind()}
          />
        ) : (
          <Button title={t('cover.renewed')} onPress={() => renew('insurance')} />
        )
      }
    >
      <View className="gap-2.5 px-1 pt-1 pb-1">
        <View className="flex-row items-end gap-2">
          <Num
            variant="large"
            value={formatKm(Math.abs(state.daysLeft))}
            tone={state.daysLeft <= 14 ? 'bad' : 'ink'}
          />
          <Text variant="heading" tone="ink3" style={{ paddingBottom: 8 }}>
            {t(state.daysLeft < 0 ? 'cover.daysOver' : 'cover.daysLeft')}
          </Text>
        </View>
        {state.daysLeft > 0 ? (
          <>
            <Ticks
              total={total}
              height={30}
              stroke={3.2}
              runs={[
                { count: grey, color: color['tick-off'] },
                { count: total - grey, color: state.daysLeft <= 14 ? color.bad : color.cover },
              ]}
            />
            <View className="flex-row justify-between">
              <Text variant="support" tone="ink2">
                {t('cover.today')}
              </Text>
              {canSoon ? (
                <Text variant="small">
                  {t('cover.renewFrom', { date: shortDate(state.renewFrom) })}
                </Text>
              ) : (
                <Text variant="small">{t('dash.renewNow')}</Text>
              )}
              <Text variant="support" tone="ink2">
                {shortDate(until)}
              </Text>
            </View>
          </>
        ) : null}
      </View>
      {ncd !== null && next !== null ? (
        <Card className="gap-5">
          <Text variant="fact">
            {ncd >= top
              ? t('cover.ncdTop', { percent: top })
              : t('cover.ncdTitle', {
                  month: monthName((vehicle.insurance_until ?? until).slice(0, 7)),
                  percent: next,
                })}
          </Text>
          <Stairs
            steps={steps.map((s) => ({ label: `${s}%`, value: s }))}
            next={steps.indexOf(next)}
          />
        </Card>
      ) : (
        <Section title={t('cover.ncdNow')}>
          <ChipWrap>
            {reference.ncd[vehicle.kind].map((s) => (
              <Chip
                key={s}
                title={`${s}%`}
                onPress={() => write({ table: 'vehicle', put: { ...vehicle, ncd_percent: s } })}
              />
            ))}
          </ChipWrap>
        </Section>
      )}
      <Card className="py-1">
        <Rows>
          <Row
            start={number(1)}
            title={t('log.insurance')}
            detail={
              last
                ? t('cover.lastYear', { amount: formatRm(last.amount_sen) })
                : vehicle.insurance_until
                  ? shortDate(vehicle.insurance_until)
                  : t('cover.noDate')
            }
            end={
              premium !== null ? (
                <Text variant="label">
                  {t('cover.about', { amount: formatRmShort(Math.round(premium / 100) * 100) })}
                </Text>
              ) : null
            }
            chevron={premium === null}
            onPress={() => renew('insurance')}
          />
          <Row
            start={number(2)}
            title={t('log.roadTax')}
            detail={
              vehicle.power === 'ev' && vehicle.motor_kw
                ? t('cover.motor', { kw: vehicle.motor_kw })
                : vehicle.cc
                  ? t('cover.engine', {
                      cc: formatKm(vehicle.cc),
                      region: t(`regions.${vehicle.region}`),
                    })
                  : vehicle.road_tax_until
                    ? shortDate(vehicle.road_tax_until)
                    : t('cover.noDate')
            }
            end={tax !== null ? <Text variant="label">{formatRmShort(tax)}</Text> : null}
            chevron={tax === null}
            onPress={() => renew('road_tax')}
          />
        </Rows>
      </Card>
      <Text variant="caption" tone="ink3" center>
        {t('cover.needsInsurance')}
      </Text>
      <Button
        look="quiet"
        size="md"
        icon="arrow-up-right-bold"
        title="MyJPJ"
        onPress={() =>
          void Linking.openURL(
            Platform.OS === 'ios' ? reference.links.myJpjIos : reference.links.myJpjAndroid,
          )
        }
      />
      <Text variant="caption" tone="ink3" center>
        {t('cover.official')}
      </Text>
    </Screen>
  )
}
