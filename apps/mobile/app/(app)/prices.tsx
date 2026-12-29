import {
  addDays,
  budiPrice,
  formatRm,
  type Grade as GradeName,
  marketPrice,
  type PriceWeek,
} from '@kete/shared'
import * as Linking from 'expo-linking'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useCurrentVehicle, usePriceWeek, useReference } from '@/data'
import { FillAdviceNotice } from '@/features/insights/Insights'
import { setChoice, useChoices } from '@/features/reminders/choices'
import { watchPrices } from '@/features/reminders/prices'
import { monthName, shortDate, today } from '@/lib/dates'
import { askToNotify } from '@/lib/notify'
import {
  Card,
  Grade,
  Icon,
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
    grade: t(`grades.${grade}`),
    month: first ? monthName(first.date.slice(0, 7)) : '',
  }

  const change = (g: GradeName) => {
    const by = before ? of(week, g) - of(before, g) : 0
    return by === 0
      ? t('prices.same')
      : t(by > 0 ? 'prices.up' : 'prices.down', { sen: Math.abs(by) })
  }
  const tell = async (on: boolean) => {
    if (on && !(await askToNotify())) {
      toast({ title: t('reminders.refused'), icon: 'bell-fill' })
      return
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
            const kept = budiPrice(week, g)
            const on = g === grade
            return (
              <Press
                key={g}
                feel="tick"
                onPress={() => setGrade(g)}
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${t(`grades.${g}`)}, ${formatRm(kept ?? of(week, g))}`}
                className="min-h-[74px] flex-row items-center gap-3.5 py-2"
              >
                <Grade grade={g} size={46} />
                <View className="flex-1">
                  <Text variant="label">
                    {kept === null
                      ? t(`grades.${g}`)
                      : t('prices.withBudi', { grade: t(`grades.${g}`) })}
                  </Text>
                  <Text variant="support" tone="ink2">
                    {kept === null
                      ? change(g)
                      : t('prices.market', { price: formatRm(of(week, g)) })}
                  </Text>
                </View>
                <Text variant="title">{((kept ?? of(week, g)) / 100).toFixed(2)}</Text>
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
      <Press
        accessibilityRole="link"
        hitSlop={10}
        className="flex-row items-center justify-center gap-1.5"
        onPress={() => void Linking.openURL('https://data.gov.my/data-catalogue/fuelprice')}
      >
        <Icon name="info-fill" size={14} tone="ink3" />
        <Text variant="caption" tone="ink3" style={{ textDecorationLine: 'underline' }}>
          {t('prices.source')}
        </Text>
      </Press>
    </Screen>
  )
}
