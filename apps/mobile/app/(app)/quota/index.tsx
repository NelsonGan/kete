import { dateOf, formatLitres, litresByDay, type Person, QUOTA_TOLERANCE_ML } from '@kete/shared'
import * as Linking from 'expo-linking'
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useActions, useCurrentVehicle, useDriver, usePeople, useQuota, useReference } from '@/data'
import { PersonSwitch } from '@/features/PersonSwitch'
import { monthName, sayClock, sayDate, shortDate, today } from '@/lib/dates'
import { useTheme } from '@/theme'
import {
  Button,
  Calendar,
  Card,
  Chip,
  ChipWrap,
  type DayMark,
  Empty,
  Num,
  Row,
  Screen,
  Section,
  Text,
  Ticks,
  Tile,
  TopBar,
} from '@/ui'

export default function QuotaRoute() {
  const { t } = useTranslation()
  const router = useRouter()
  const [vehicle] = useCurrentVehicle()
  const driver = useDriver(vehicle)
  const people = usePeople().filter((p) => p.budi)
  const [picked, setPicked] = useState<string | null>(null)
  const person = people.find((p) => p.id === (picked ?? driver?.id)) ?? people[0]
  if (!person) {
    return (
      <Screen bar={<TopBar title={t('quota.title')} />}>
        <Empty
          icon="identification-card-fill"
          title={t('quota.none')}
          detail={t('quota.noneDetail')}
        >
          <Button title={t('settings.drivers')} onPress={() => router.push('/settings/drivers')} />
        </Empty>
      </Screen>
    )
  }
  return (
    <Screen bar={<TopBar title={t('quota.title')} />}>
      <PersonSwitch people={people} value={person.id} onChange={setPicked} />
      <Quota key={person.id} person={person} />
    </Screen>
  )
}

const PER_TICK = 5_000

function Quota({ person }: { person: Person }) {
  const { t } = useTranslation()
  const router = useRouter()
  const { color } = useTheme()
  const { reference } = useReference()
  const { write } = useActions()
  const quota = useQuota(person)
  const marks = useMemo(() => {
    const days = new Map<string, DayMark>()
    const most = 45_000
    for (const [date, ml] of litresByDay(quota?.fills ?? [])) {
      days.set(date, { fill: Math.min(1, ml / most), label: `${Math.round(ml / 1000)} L` })
    }
    return days
  }, [quota?.fills])
  if (!quota) return null

  // One tick is five litres, grouped by fill. What the portal knows and the log
  // does not comes first, as its own group.
  const total = Math.max(20, Math.min(70, Math.round(quota.quotaMl / PER_TICK)))
  const scale = quota.quotaMl / total
  const groups = [
    quota.unexplainedMl > QUOTA_TOLERANCE_ML ? quota.unexplainedMl : 0,
    ...quota.fills.map((f) => f.ml),
  ]
    .map((ml) => Math.round(ml / scale))
    .filter((n) => n > 0)
  const gaps: number[] = []
  let at = 0
  for (const n of groups) {
    at += n
    if (at < total) gaps.push(at)
  }
  const ordinary = reference.budi95.quota
    .filter((q) => q.from <= today())
    .reduce((a, b) => (a.from > b.from ? a : b)).litres
  const limits = [
    { litres: null, title: t('quota.ordinary', { litres: ordinary }) },
    ...reference.budi95.eHailing
      .filter((l) => l > ordinary)
      .map((l) => ({ litres: l, title: t('quota.eHailing', { litres: l }) })),
    {
      litres: reference.budi95.dieselPickup,
      title: t('quota.pickup', { litres: reference.budi95.dieselPickup }),
    },
  ]
  const matches = quota.checkedAt !== null && Math.abs(quota.unexplainedMl) <= QUOTA_TOLERANCE_ML
  return (
    <>
      <View className="gap-2.5 px-1 pt-1">
        <View className="flex-row items-end gap-1.5">
          <Num variant="large" value={formatLitres(Math.round(quota.usedMl / 1000) * 1000)} />
          <Text variant="heading" tone="ink3" style={{ paddingBottom: 7 }}>
            {t('quota.of', { litres: formatLitres(quota.quotaMl) })}
          </Text>
        </View>
        <Ticks
          total={total}
          height={36}
          stroke={3.2}
          gapAfter={gaps}
          // More logged than the portal says: the bar goes by the portal, as the number does.
          runs={[
            {
              count: Math.min(
                total,
                quota.unexplainedMl < 0 ? Math.round(quota.usedMl / scale) : at,
              ),
              color: color.fuel,
            },
          ]}
        />
        <Text variant="support" tone="ink2">
          {quota.fills.length
            ? t('quota.pace', {
                fills: t('quota.fills', { count: quota.fills.length }),
                litres: Math.round(quota.paceMl / 1000),
              })
            : t('quota.noFills')}
        </Text>
      </View>
      <Card className="gap-2">
        <View className="flex-row items-center justify-between pb-1">
          <Text variant="label">{monthName(quota.month)}</Text>
          <Text variant="support" tone="ink2">
            {t('quota.resets', { date: shortDate(quota.resetsOn) })}
          </Text>
        </View>
        <Calendar month={quota.month} today={today()} marks={marks} ring={quota.resetsOn} />
      </Card>
      <Card className="gap-3 pt-2.5">
        <Row
          start={<Tile icon="identification-card-fill" />}
          title={matches ? t('quota.matches') : t('quota.unchecked')}
          titleLines={2}
          detail={
            quota.checkedAt
              ? t('quota.checked', {
                  when: `${sayDate(dateOf(quota.checkedAt)).toLowerCase()}, ${sayClock(quota.checkedAt)}`,
                })
              : t('quota.uncheckedDetail')
          }
        />
        <Button
          look="quiet"
          size="md"
          title={t(quota.checkedAt ? 'quota.again' : 'quota.check')}
          onPress={() => router.push({ pathname: '/quota/check', params: { person: person.id } })}
        />
      </Card>
      <Card className="py-1.5">
        <Row
          start={<Tile group="fuel" />}
          title={t('quota.beforeLink')}
          detail={t('quota.beforeLinkDetail')}
          chevron
          onPress={() => router.push('/quota/before')}
        />
      </Card>
      <Section title={t('quota.limit')}>
        <ChipWrap>
          {limits.map((limit) => {
            const ml = limit.litres === null ? null : limit.litres * 1000
            return (
              <Chip
                key={limit.title}
                title={limit.title}
                on={person.quota_ml === ml}
                onPress={() => write({ table: 'person', put: { ...person, quota_ml: ml } })}
              />
            )
          })}
        </ChipWrap>
      </Section>
      <Text variant="caption" tone="ink3" center>
        {t('quota.estimate')} {t('quota.shared')}
      </Text>
      <Button
        look="quiet"
        size="md"
        title={t('quota.portal')}
        icon="arrow-up-right-bold"
        onPress={() => void Linking.openURL(reference.links.budi)}
      />
    </>
  )
}
