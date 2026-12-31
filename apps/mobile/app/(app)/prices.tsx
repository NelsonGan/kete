import {
  addDays,
  formatRm,
  type Grade as GradeName,
  litrePrice,
  marketPrice,
  type PriceWeek,
} from '@kete/shared'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useCurrentVehicle, useHasBudi, usePriceWeek, useReference } from '@/data'
import { FillAdviceNotice } from '@/features/insights/Insights'
import { setChoice, useChoices } from '@/features/reminders/choices'
import { watchPrices } from '@/features/reminders/prices'
import { track } from '@/lib/analytics'
import { monthName, shortDate, today } from '@/lib/dates'
import { askToNotify } from '@/lib/notify'
import {
  Card,
  Grade,
  Press,
  Row,
  Rows,
  Screen,
  Segmented,
  StepChart,
  Text,
  Tile,
  Toggle,
  TopBar,
  useToast,
} from '@/ui'

const GRADES: readonly GradeName[] = ['95', '97', 'diesel']
type Span = 'quarter' | 'year' | 'all'
const WEEKS: Record<Span, number> = { quarter: 13, year: 52, all: Number.POSITIVE_INFINITY }

export default function Prices() {
  const { t } = useTranslation()
  const toast = useToast()
  const { prices } = useReference()
  const week = usePriceWeek()
  const [vehicle] = useCurrentVehicle()
  const hasBudi = useHasBudi(vehicle)
  const { prices: telling } = useChoices()
  const [grade, setGrade] = useState<GradeName>('97')
  const [span, setSpan] = useState<Span>('quarter')
  const history = useMemo(
    () => [...prices].filter((p) => p.date <= today()).sort((a, b) => (a.date < b.date ? -1 : 1)),
    [prices],
  )
  const before = history.at(-2)
  const recent = history.slice(-WEEKS[span])
  const of = (w: PriceWeek, g: GradeName) => marketPrice(w, g, vehicle?.region)
  const values = recent.map((w) => of(w, grade))
  const first = recent[0]
  const last = recent.at(-1)
  const moved = first && last ? of(last, grade) - of(first, grade) : 0
  const names = {
    // The chart follows the market, which is not the price in the row above it.
    grade:
      litrePrice(week, grade, vehicle?.region, hasBudi).marketSen === null
        ? t(`grades.${grade}`)
        : t('prices.atMarket', { grade: t(`grades.${grade}`) }),
    month: first ? monthName(first.date.slice(0, 7)) : '',
  }

  const change = (g: GradeName) => {
    const by = before ? of(week, g) - of(before, g) : 0
    return by === 0
      ? t('prices.same')
      : t(by > 0 ? 'prices.up' : 'prices.down', { sen: Math.abs(by) })
  }
  const tell = async (on: boolean) => {
    if (on) {
      const allowed = await askToNotify()
      track('Reminders Answered', { allowed, where: 'prices' })
      if (!allowed) {
        toast({ title: t('reminders.refused'), icon: 'bell-fill' })
        return
      }
    }
    setChoice('prices', on)
    await watchPrices(on)
  }
  return (
    <Screen
      bar={
        <TopBar
          center={
            <View className="items-center">
              <Text variant="label" accessibilityRole="header">
                {t('prices.title')}
              </Text>
              <Text variant="caption" tone="ink2">
                {t('prices.until', { date: shortDate(addDays(week.date, 6)) })}
              </Text>
            </View>
          }
        />
      }
    >
      {vehicle ? <FillAdviceNotice vehicle={vehicle} /> : null}
      <Card className="py-1">
        <Rows>
          {GRADES.map((g) => {
            const { sen, marketSen } = litrePrice(week, g, vehicle?.region, hasBudi)
            const title =
              marketSen === null
                ? t(`grades.${g}`)
                : t('prices.withBudi', { grade: t(`grades.${g}`) })
            const detail =
              marketSen === null ? change(g) : t('prices.market', { price: formatRm(marketSen) })
            const on = g === grade
            return (
              <Press
                key={g}
                feel="tick"
                onPress={() => setGrade(g)}
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${title}, ${formatRm(sen)}, ${detail}`}
                className="min-h-[74px] flex-row items-center gap-3.5 py-2"
              >
                <Grade grade={g} size={46} />
                <View className="flex-1">
                  <Text variant="label">{title}</Text>
                  <Text variant="support" tone="ink2">
                    {detail}
                  </Text>
                </View>
                <Text variant="title">{(sen / 100).toFixed(2)}</Text>
              </Press>
            )
          })}
        </Rows>
      </Card>
      {values.length > 1 && first && last ? (
        <Card className="gap-5">
          <Text variant="fact">
            {moved === 0
              ? t('prices.steady', names)
              : t(moved < 0 ? 'prices.cheaper' : 'prices.dearer', {
                  ...names,
                  amount: formatRm(Math.abs(moved)),
                })}
          </Text>
          <Segmented
            options={[
              { value: 'quarter', title: t('months', { count: 3 }) },
              { value: 'year', title: t('care.years', { count: 1 }) },
              { value: 'all', title: t('prices.all') },
            ]}
            value={span}
            onChange={setSpan}
          />
          <StepChart
            key={span}
            label={names.grade}
            values={values}
            role={grade === '95' ? 'fuel' : grade === '97' ? 'toll' : 'tick'}
            format={(sen) => (sen / 100).toFixed(2)}
            dates={recent.map((w) => shortDate(w.date))}
            to={shortDate(addDays(last.date, 6))}
          />
        </Card>
      ) : null}
      <Card className="py-1">
        <Rows>
          <Row
            start={<Tile icon="calendar-dots-fill" />}
            title={t('prices.next')}
            detail={t('prices.nextDetail')}
          />
          <Row
            title={t('prices.tell')}
            titleLines={2}
            end={<Toggle on={telling} onChange={(on) => void tell(on)} label={t('prices.tell')} />}
          />
        </Rows>
      </Card>
    </Screen>
  )
}
