import {
  dateOf,
  formatAmount,
  formatRmShort,
  formatSen,
  monthOf,
  monthSummary,
  shiftMonth,
  spendByDay,
  type Vehicle,
} from '@kete/shared'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useEntries, useSummary } from '@/data'
import { useNow } from '@/data/summary'
import { useThisVehicle } from '@/features/useThisVehicle'
import { useWords } from '@/features/words'
import { longDate, monthName, today } from '@/lib/dates'
import { shareView, type ViewRef } from '@/lib/share'
import { groupRole } from '@/theme'
import {
  Card,
  DayBars,
  Empty,
  Money,
  RoundButton,
  Row,
  Rows,
  Say,
  Screen,
  Section,
  Text,
  Tile,
  TopBar,
  useLeave,
} from '@/ui'

export default function MonthRoute() {
  const vehicle = useThisVehicle()
  return vehicle ? <Month vehicle={vehicle} /> : <Screen bar={<TopBar />} />
}

function Month({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation()
  const router = useRouter()
  const leave = useLeave()
  const words = useWords()
  const card = useRef<ViewRef>(null)
  const params = useLocalSearchParams<{ month?: string }>()
  const now = useNow()
  const thisMonth = monthOf(now)
  const [month, setMonth] = useState(params.month ?? thisMonth)
  const [day, setDay] = useState<string | null>(null)
  const entries = useEntries(vehicle.id)
  const { readings } = useSummary(vehicle)
  const { summary, before, days } = useMemo(
    () => ({
      summary: monthSummary(vehicle, entries, readings, month, now),
      before: monthSummary(vehicle, entries, readings, shiftMonth(month, -1), now),
      days: spendByDay(entries, month),
    }),
    [vehicle, entries, readings, month, now],
  )
  const { costs } = summary
  const gap = costs.totalSen - before.costs.totalSen
  const lastMonth = monthName(shiftMonth(month, -1))
  const move = (by: number) => {
    setMonth(shiftMonth(month, by))
    setDay(null)
  }
  const onDay = day ? entries.filter((e) => e.amount_sen > 0 && dateOf(e.at) === day) : []
  return (
    <Screen
      bar={
        <View className="h-12 flex-row items-center justify-between">
          <RoundButton icon="x-bold" label={t('close')} onPress={leave} />
          <View className="flex-row items-center gap-1">
            <RoundButton icon="caret-left-bold" label={lastMonth} onPress={() => move(-1)} />
            <View className="min-w-[128px] items-center">
              <Text variant="label" accessibilityRole="header">
                {monthName(month)}
              </Text>
            </View>
            <RoundButton
              icon="caret-right-bold"
              label={t('next')}
              disabled={month >= thisMonth}
              onPress={() => move(1)}
            />
          </View>
          {costs.totalSen > 0 ? (
            <RoundButton
              icon="export-bold"
              label={t('share')}
              onPress={() => void shareView(card, monthName(month))}
            />
          ) : (
            <View className="w-11" />
          )}
        </View>
      }
    >
      {/* One view, so it can be sent as one picture. */}
      <View ref={card} collapsable={false} className="gap-3 bg-canvas">
        <View className="gap-1 px-1 pt-2 pb-1">
          <Money sen={costs.totalSen} variant="large" />
          {before.costs.totalSen > 0 && costs.totalSen > 0 ? (
            <Say variant="body">
              {Math.abs(gap) < 100
                ? t('month.same', { month: lastMonth })
                : t(gap < 0 ? 'month.less' : 'month.more', {
                    amount: formatRmShort(Math.round(Math.abs(gap) / 100) * 100),
                    month: lastMonth,
                  })}
            </Say>
          ) : null}
        </View>
        {costs.totalSen === 0 ? (
          <Empty icon="coins-fill" title={t('month.empty', { month: monthName(month) })} />
        ) : (
          <>
            <Card>
              <DayBars
                days={days.map((d) => ({
                  key: d.date,
                  value: d.sen,
                  role: d.group ? groupRole[d.group] : null,
                  spoken: `${longDate(d.date)}, ${formatRmShort(d.sen)}`,
                }))}
                labels={[1, 8, 15, 22, days.length].map((n) => ({ at: n - 1, text: String(n) }))}
                onPick={(key) => setDay(day === key ? null : key)}
              />
            </Card>
            {day && onDay.length ? (
              <Section title={longDate(day)}>
                <Card className="py-1">
                  <Rows>
                    {onDay.map((e) => (
                      <Row
                        key={e.id}
                        title={words.entry(e).title}
                        end={<Text variant="label">{formatAmount(e.amount_sen)}</Text>}
                        onPress={() =>
                          router.push({ pathname: '/entry/[id]', params: { id: e.id } })
                        }
                      />
                    ))}
                  </Rows>
                </Card>
              </Section>
            ) : null}
            <Card className="py-1">
              <Rows>
                {costs.groups.map((g) => (
                  <Row
                    key={g.group}
                    start={
                      <Tile
                        group={g.group}
                        icon={
                          g.group === 'fuel' && vehicle.power === 'ev'
                            ? 'lightning-fill'
                            : undefined
                        }
                      />
                    }
                    title={t(
                      `groups.${g.group === 'fuel' && vehicle.power === 'ev' ? 'charge' : g.group}`,
                    )}
                    detail={t(`month.count.${g.group}`, { count: g.count })}
                    end={<Text variant="fact">{formatAmount(g.sen)}</Text>}
                  />
                ))}
              </Rows>
            </Card>
            {summary.senPerKm !== null ? (
              <Text tone="ink2" center>
                {t('month.each', { sen: formatSen(summary.senPerKm) })}
              </Text>
            ) : null}
            {month.slice(0, 4) === today().slice(0, 4) ? null : (
              <Text variant="caption" tone="ink3" center>
                {month.slice(0, 4)}
              </Text>
            )}
          </>
        )}
      </View>
    </Screen>
  )
}
