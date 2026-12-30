import {
  type CostGroup,
  costWord,
  coverState,
  dateOf,
  daysBetween,
  type Entry,
  formatAmount,
  formatKm,
  formatRm,
  formatRmShort,
  formatSen,
  isCharge,
  isFill,
  litrePrice,
  nextPriceDate,
  shareTicks,
  type Tank,
  type Vehicle,
  type VehicleSummary,
} from '@kete/shared'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useDriver, usePriceWeek } from '@/data'
import { useWords } from '@/features/words'
import { longDate, monthName, sayDate, today } from '@/lib/dates'
import { joinPhrases } from '@/lib/phrases'
import { groupRole, useTheme } from '@/theme'
import { Brand, Card, Grade, Icon, Money, Num, Press, Row, Rows, Text, Ticks, Tile } from '@/ui'

/** What the month came to, and what it was made of. */
export function MonthCard({ vehicle, summary }: { vehicle: Vehicle; summary: VehicleSummary }) {
  const { t } = useTranslation()
  const { color } = useTheme()
  const router = useRouter()
  const { month } = summary
  const { groups, totalSen } = month.costs
  const ticks = shareTicks(
    groups.map((g) => g.sen),
    60,
  )
  return (
    <Card
      onPress={() => router.push('/month')}
      label={`${monthName(month.month)}, ${formatRmShort(totalSen)}`}
    >
      <View className="flex-row items-center justify-between">
        <Text variant="label">{monthName(month.month)}</Text>
        {month.senPerKm !== null ? (
          <Text variant="support" tone="ink2">
            {t('receipt.senKm', { sen: formatSen(month.senPerKm) })}
          </Text>
        ) : null}
      </View>
      <Money sen={totalSen} variant="number" />
      <View className="pt-3 pb-3.5">
        <Ticks
          total={60}
          height={30}
          stroke={3.4}
          runs={groups.map((g, i) => ({ count: ticks[i] ?? 0, color: color[groupRole[g.group]] }))}
        />
      </View>
      <View className="flex-row flex-wrap justify-between gap-y-2">
        {groups.map((g) => (
          <Legend key={g.group} group={g.group} word={costWord(g.group, vehicle)} sen={g.sen} />
        ))}
      </View>
    </Card>
  )
}

function Legend({
  group,
  word,
  sen,
}: {
  group: CostGroup
  word: ReturnType<typeof costWord>
  sen: number
}) {
  const { t } = useTranslation()
  const { color } = useTheme()
  return (
    <View className="flex-row items-center gap-2" style={{ width: '48%' }}>
      <View
        className="rounded-full"
        style={{ width: 4, height: 17, backgroundColor: color[groupRole[group]] }}
      />
      <Text variant="support" tone="ink2" numberOfLines={1} style={{ flex: 1 }}>
        {t(word === 'toll' ? 'groups.tollShort' : `groups.${word}`)}
      </Text>
      <Text variant="small">{formatAmount(sen)}</Text>
    </View>
  )
}

const HALF = 'min-h-[178px] flex-1 justify-between rounded-card p-[18px]'

export function LastFillCard({
  vehicle,
  entries,
  summary,
}: {
  vehicle: Vehicle
  entries: Entry[]
  summary: VehicleSummary
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const ev = vehicle.power === 'ev'
  const last = ev ? entries.find(isCharge) : entries.find(isFill)
  const fits = (x: Tank) => x.entryId === last?.id && !x.suspect
  const measured = ev ? undefined : summary.tanks.find(fits)
  const tank = measured ?? (ev ? undefined : summary.estimates.find(fits))
  const litres = last?.kind === 'fuel' ? last.detail.litres_ml / 1000 : null
  const kwh = last?.kind === 'charge' ? last.detail.energy_wh / 1000 : null
  return (
    <Press
      className={`${HALF} bg-card`}
      onPress={() => router.push('/use')}
      accessibilityLabel={t(ev ? 'dash.lastCharge' : 'dash.lastFill')}
    >
      <View className="flex-row items-start justify-between gap-2">
        <Text variant="label" style={{ flex: 1 }}>
          {t(ev ? 'dash.lastCharge' : 'dash.lastFill')}
        </Text>
        <Brand
          brand={last?.place_brand}
          name={last?.place_name}
          size={36}
          icon={ev ? 'lightning-fill' : 'gas-pump-fill'}
        />
      </View>
      <View>
        <Num
          variant="title"
          before={tank && !measured ? '~' : undefined}
          value={
            tank
              ? tank.kmPerL.toFixed(1)
              : litres !== null
                ? litres.toFixed(1)
                : kwh !== null
                  ? kwh.toFixed(1)
                  : '–'
          }
          unit={tank ? 'km/L' : litres !== null ? 'L' : kwh !== null ? 'kWh' : undefined}
        />
        <Text variant="support" tone="ink2" numberOfLines={1}>
          {last
            ? joinPhrases(sayDate(dateOf(last.at)), formatRmShort(last.amount_sen))
            : t('dash.never')}
        </Text>
      </View>
    </Press>
  )
}

/** What the car has done, which everything else is counted from. An estimate says it is one. */
export function OdometerCard({ vehicle, summary }: { vehicle: Vehicle; summary: VehicleSummary }) {
  const { t } = useTranslation()
  const router = useRouter()
  const words = useWords()
  const known = words.odometer(vehicle, summary)
  return (
    <Press
      className={`${HALF} bg-card`}
      onPress={() => router.push({ pathname: '/log/odometer', params: { vehicle: vehicle.id } })}
      accessibilityLabel={`${t('log.odometerTitle')}, ${known?.replace('~', `${t('about')} `) ?? t('dash.never')}`}
    >
      <View className="flex-row items-start justify-between gap-2">
        <Text variant="label" style={{ flex: 1 }}>
          {t('log.odometerTitle')}
        </Text>
        <View
          className="items-center justify-center rounded-full bg-fill"
          style={{ width: 36, height: 36 }}
        >
          <Icon name="gauge-fill" size={18} />
        </View>
      </View>
      <View>
        <Num
          variant="title"
          value={known ? formatKm(summary.odo.km) : '–'}
          unit={known ? 'km' : undefined}
        />
        <Text variant="support" tone="ink2" numberOfLines={2}>
          {!known
            ? t('dash.never')
            : summary.odo.exact
              ? sayDate(dateOf(summary.readings.at(-1)?.at ?? Date.now()))
              : t('dash.estimated')}
        </Text>
      </View>
    </Press>
  )
}

/** What this driver pays for the fuels the vehicle takes. The rest are a tap away. */
export function PriceCard({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const router = useRouter()
  const week = usePriceWeek()
  const hasBudi = useDriver(vehicle)?.budi ?? false
  const grades = vehicle.power === 'diesel' ? (['diesel'] as const) : (['95', '97'] as const)
  const prices = grades.map((grade) => {
    const { sen, marketSen } = litrePrice(week, grade, vehicle.region, hasBudi)
    const name = t(`grades.${grade}`)
    return {
      grade,
      price: (sen / 100).toFixed(2),
      title: marketSen === null ? name : t('prices.withBudi', { grade: name }),
      detail: marketSen === null ? null : t('prices.market', { price: formatRm(marketSen) }),
      spoken: formatRm(sen),
    }
  })
  const next = nextPriceDate(Date.now())
  return (
    <Card
      onPress={() => router.push('/prices')}
      label={[
        t('dash.price'),
        ...prices.flatMap((p) => [p.title, p.spoken, p.detail].filter((said) => said !== null)),
      ].join(', ')}
      className="gap-1 pb-1.5"
    >
      <View className="flex-row items-center justify-between">
        <Text variant="label">{t('dash.price')}</Text>
        <Text variant="support" tone="ink2">
          {daysBetween(today(), next) <= 7 ? t('dash.priceNew') : longDate(next)}
        </Text>
      </View>
      <Rows>
        {prices.map(({ grade, price, title, detail }) => (
          <Row
            key={grade}
            start={<Grade grade={grade} size={40} />}
            title={title}
            detail={detail}
            detailTone="ink2"
            end={<Text variant="title">{price}</Text>}
          />
        ))}
      </Rows>
    </Card>
  )
}

export function CoverCard({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const router = useRouter()
  const words = useWords()
  const { color } = useTheme()
  const dates = [vehicle.insurance_until, vehicle.road_tax_until].filter((d) => d !== null)
  const until = [...dates].sort()[0] ?? null
  const state = until ? coverState(until, today()) : null
  const detail = !state
    ? t('dash.coverSet')
    : state.status === 'expired'
      ? t('dash.expired', { when: words.inDays(state.daysLeft) })
      : state.canRenew
        ? t('dash.renewNow')
        : t('dash.renewFrom', { date: longDate(state.renewFrom).replace(/ \d{4}$/, '') })
  return (
    <Card
      className="py-1.5"
      onPress={() => router.push('/cover')}
      label={`${t('dash.cover')}, ${detail}`}
    >
      <Row
        start={<Tile group="cover" />}
        title={t('dash.cover')}
        detail={detail}
        end={
          state && state.daysLeft >= 0 ? (
            <Text variant="support" color={state.daysLeft <= 14 ? color.bad : color.ink2}>
              {words.span(state.daysLeft)}
            </Text>
          ) : state ? (
            <Icon name="warning-octagon-fill" size={23} tone="bad" />
          ) : (
            <Icon name="caret-right-bold" size={18} tone="ink3" />
          )
        }
      />
    </Card>
  )
}

/** Something kept an eye on that has a screen of its own and no one number to show. */
export function LinkCard({ to }: { to: 'wash' | 'claims' }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [title, detail] =
    to === 'wash'
      ? [t('wash.title'), t('garage.washDetail')]
      : [t('claims.title'), t('garage.claimsDetail')]
  return (
    <Card className="py-1.5" onPress={() => router.push(`/${to}`)} label={`${title}, ${detail}`}>
      <Row
        start={to === 'wash' ? <Tile group="wash" /> : <Tile icon="briefcase-fill" />}
        title={title}
        detail={detail}
        end={<Icon name="caret-right-bold" size={18} tone="ink3" />}
      />
    </Card>
  )
}
