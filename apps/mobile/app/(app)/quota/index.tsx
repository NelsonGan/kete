import {
  dateOf,
  formatLitres,
  litresByDay,
  type Person,
  QUOTA_TOLERANCE_ML,
  sameDriver,
  wholeDriver,
} from '@kete/shared'
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useActions, useCurrentVehicle, useDriver, usePeople, useQuota, useTable } from '@/data'
import { PersonSwitch } from '@/features/PersonSwitch'
import { useLimits } from '@/features/quota/limits'
import { monthName, sayClock, sayDateInline, shortDate, today } from '@/lib/dates'
import { joinPhrases } from '@/lib/phrases'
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
  const person =
    people.find((p) => (picked ? p.id === picked : driver && sameDriver(p, driver))) ?? people[0]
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
  const { saveDriver } = useActions()
  const quota = useQuota(person)
  const limits = useLimits()
  const people = Object.values(useTable('person'))
  const limit = wholeDriver(person, people, Date.now()).quota_ml
  const marks = useMemo(() => {
    const days = new Map<string, DayMark>()
    const most = 45_000
    for (const [date, ml] of litresByDay(quota?.fills ?? [])) {
      days.set(date, { fill: Math.min(1, ml / most), label: `${Math.round(ml / 1000)} L` })
    }
    return days
  }, [quota?.fills])
  if (!quota) return null

  // One tick is five litres.
  const total = Math.max(20, Math.min(70, Math.round(quota.quotaMl / PER_TICK)))
  const left = formatLitres(Math.round(quota.leftMl / 1000) * 1000)
  const matches = quota.checkedAt !== null && Math.abs(quota.unexplainedMl) <= QUOTA_TOLERANCE_ML
  return (
    <>
      <View className="gap-2.5 px-1 pt-1">
        <View className="flex-row items-end gap-1.5">
          {/* Worked out from what was logged, so it is never shown as exact. */}
          <Num
            variant="large"
            before="~"
            value={left}
            accessibilityLabel={`${t('about')} ${left}`}
          />
          <Text
            variant="heading"
            tone="ink3"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={{ paddingBottom: 7, flexShrink: 1 }}
          >
            {t('quota.of', { litres: formatLitres(quota.quotaMl) })}
          </Text>
        </View>
        <Ticks
          total={total}
          height={36}
          stroke={3.2}
          runs={[
            {
              count: Math.round(quota.quotaMl ? (quota.leftMl / quota.quotaMl) * total : 0),
              color: color.fuel,
            },
          ]}
        />
        {quota.fills.length ? (
          <Text variant="support" tone="ink2">
            {t('quota.pace', {
              fills: t('quota.fills', { count: quota.fills.length }),
              litres: Math.round(quota.paceMl / 1000),
            })}
          </Text>
        ) : null}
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
                  when: joinPhrases(
                    sayDateInline(dateOf(quota.checkedAt)),
                    sayClock(quota.checkedAt),
                  ),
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
          {limits.map(({ ml, title }) => (
            <Chip
              key={title}
              title={title}
              on={limit === ml}
              onPress={() => saveDriver(person, { quota_ml: ml })}
            />
          ))}
        </ChipWrap>
      </Section>
    </>
  )
}
