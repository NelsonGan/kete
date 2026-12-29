import { type DateString, type MonthString, shiftMonth } from '@kete/shared'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FlatList, View } from 'react-native'
import { monthName, monthNames, monthYear, today } from '@/lib/dates'
import { useTheme } from '@/theme'
import { Calendar } from './Calendar'
import { Chip } from './Choice'
import { Icon } from './Icon'
import { Press } from './Press'
import { Text } from './Text'

/** The month being looked at, with the ones either side of it an arrow away. */
export function MonthSwitch({
  month,
  onChange,
  min,
  max,
  choosing,
  onChoose,
}: {
  month: MonthString
  onChange: (month: MonthString) => void
  min?: MonthString
  max?: MonthString
  /** Whether a list of months is open, for a switch whose name opens one. */
  choosing?: boolean
  onChoose?: () => void
}) {
  const { t } = useTranslation()
  const arrow = (by: 1 | -1) => {
    const next = shiftMonth(month, by)
    const off = by === 1 ? Boolean(max && next > max) : Boolean(min && next < min)
    return (
      <Press
        disabled={off || choosing}
        onPress={() => onChange(next)}
        accessibilityLabel={t(by === 1 ? 'next' : 'back')}
        accessibilityElementsHidden={Boolean(choosing)}
        importantForAccessibility={choosing ? 'no-hide-descendants' : 'auto'}
        className="p-2"
        style={{ opacity: choosing ? 0 : 1 }}
      >
        <Icon
          name={by === 1 ? 'caret-right-bold' : 'caret-left-bold'}
          size={20}
          tone={off ? 'ink4' : 'ink'}
        />
      </Press>
    )
  }
  return (
    <View className="flex-row items-center justify-between pb-2">
      {arrow(-1)}
      {onChoose ? (
        <Press
          onPress={onChoose}
          accessibilityState={{ expanded: Boolean(choosing) }}
          className="flex-row items-center gap-1.5 px-3 py-2"
        >
          <Text variant="label">{monthYear(month)}</Text>
          <Icon name={choosing ? 'caret-up-bold' : 'caret-down-bold'} size={14} />
        </Press>
      ) : (
        <Text variant="label">{monthName(month)}</Text>
      )}
      {arrow(1)}
    </View>
  )
}

const monthIndex = (month: MonthString) => +month.slice(0, 4) * 12 + +month.slice(5, 7) - 1
const monthOf = (date: DateString): MonthString => date.slice(0, 7)
const YEAR_WIDTH = 76

/**
 * Chooses a day. Swipe or use the arrows for the next month, or tap the month's name
 * to jump to another month or year. It is the same height whatever it shows.
 */
export function DatePicker({
  value,
  start,
  max,
  shortcuts = 0,
  onPick,
}: {
  value: DateString | null
  /** Where to open when there is no date yet. */
  start?: DateString
  max?: DateString
  /** How many shortcuts beside it were tapped. One more shows the date, even the same one. */
  shortcuts?: number
  onPick: (date: DateString) => void
}) {
  const { color } = useTheme()
  const now = today()
  const [month, setMonth] = useState<MonthString>(() => {
    const wanted = value ?? start ?? now
    return monthOf(max && wanted > max ? max : wanted)
  })
  const [choosing, setChoosing] = useState(false)
  const [width, setWidth] = useState(0)
  const pages = useRef<FlatList<MonthString>>(null)

  // Fixed when it opens, so a page keeps its place while the dates change.
  const [months] = useState(() => {
    const opened = +month.slice(0, 4)
    const from = Math.min(opened, +now.slice(0, 4) - 20)
    const last = max ? monthOf(max) : `${Math.max(opened, +now.slice(0, 4) + 20)}-12`
    const first = `${from}-01`
    const count = Math.max(1, monthIndex(last) - monthIndex(first) + 1)
    return Array.from({ length: count }, (_, i) => shiftMonth(first, i))
  })
  const first = months[0] as MonthString
  const last = months[months.length - 1] as MonthString
  const within = (wanted: MonthString) => (wanted < first ? first : wanted > last ? last : wanted)
  const pageOf = (wanted: MonthString) => monthIndex(within(wanted)) - monthIndex(first)
  const years = Array.from(
    { length: +last.slice(0, 4) - +first.slice(0, 4) + 1 },
    (_, i) => +first.slice(0, 4) + i,
  )

  const go = (wanted: MonthString) => {
    setMonth(within(wanted))
    pages.current?.scrollToIndex({ index: pageOf(wanted), animated: false })
  }
  // A shortcut beside the calendar, or a day at the edge of a month, turns to its month.
  const turn = useRef(go)
  turn.current = go
  // biome-ignore lint/correctness/useExhaustiveDependencies: a shortcut can repeat the date
  useEffect(() => {
    setChoosing(false)
    if (value) turn.current(monthOf(value))
  }, [value, shortcuts])

  const page = (shown: MonthString) => (
    <Calendar month={shown} today={now} selected={value} max={max} onPick={onPick} sixWeeks />
  )
  return (
    <View>
      <MonthSwitch
        month={month}
        onChange={go}
        min={first}
        max={last}
        choosing={choosing}
        onChoose={() => setChoosing(!choosing)}
      />
      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        <View
          // Flattened and unflattened as it is hidden, the list would lose its place.
          collapsable={false}
          accessibilityElementsHidden={choosing}
          importantForAccessibility={choosing ? 'no-hide-descendants' : 'auto'}
        >
          {width ? (
            <FlatList
              key={width}
              ref={pages}
              data={months}
              keyExtractor={(shown) => shown}
              renderItem={({ item }) => <View style={{ width }}>{page(item)}</View>}
              getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
              initialScrollIndex={pageOf(month)}
              initialNumToRender={1}
              maxToRenderPerBatch={2}
              windowSize={3}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              scrollEventThrottle={16}
              onScroll={(event) => {
                const shown = months[Math.round(event.nativeEvent.contentOffset.x / width)]
                if (shown) setMonth(shown)
              }}
            />
          ) : (
            page(month)
          )}
        </View>
        {choosing ? (
          <View
            className="justify-between"
            style={{ position: 'absolute', inset: 0, backgroundColor: color.card }}
          >
            <FlatList
              data={years}
              keyExtractor={String}
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0 }}
              getItemLayout={(_, index) => ({
                length: YEAR_WIDTH,
                offset: YEAR_WIDTH * index,
                index,
              })}
              // The year before it first, so it is plain that the row goes both ways.
              initialScrollIndex={Math.max(0, +month.slice(0, 4) - +first.slice(0, 4) - 1)}
              renderItem={({ item }) => (
                <View style={{ width: YEAR_WIDTH }} className="items-center">
                  <Chip
                    look="inset"
                    title={String(item)}
                    on={item === +month.slice(0, 4)}
                    onPress={() => go(`${item}${month.slice(4)}`)}
                  />
                </View>
              )}
            />
            <View className="flex-row flex-wrap">
              {monthNames().map((name, i) => {
                const each = `${month.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`
                const on = each === month
                const off = each < first || each > last
                return (
                  <View key={each} className="w-1/3 p-1">
                    <Press
                      feel="tick"
                      disabled={off}
                      onPress={() => {
                        go(each)
                        setChoosing(false)
                      }}
                      accessibilityState={{ selected: on, disabled: off }}
                      className="h-12 items-center justify-center rounded-2xl"
                      style={{ backgroundColor: on ? color.cta : 'transparent' }}
                    >
                      <Text
                        variant="label"
                        maxFontSizeMultiplier={1.15}
                        color={on ? color['on-cta'] : off ? color.ink4 : color.ink}
                      >
                        {name}
                      </Text>
                    </Press>
                  </View>
                )
              })}
            </View>
          </View>
        ) : null}
      </View>
    </View>
  )
}
