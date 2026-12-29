import { type DateString, type MonthString, monthGrid } from '@kete/shared'
import { View } from 'react-native'
import { dayLetters, longDate } from '@/lib/dates'
import { fonts, INK, useTheme, YELLOW } from '@/theme'
import { Press } from './Press'
import { Text } from './Text'

export interface DayMark {
  /** How full to draw the day, 0 to 1, like a small tank. */
  fill: number
  label?: string
}

/** A month of days. Drawn once, for choosing a date and for seeing which days had a fill. */
export function Calendar({
  month,
  today,
  selected,
  marks,
  ring,
  max,
  onPick,
  sixWeeks,
}: {
  month: MonthString
  today: DateString
  selected?: DateString | null
  marks?: ReadonlyMap<DateString, DayMark>
  /** A day to circle, such as when the quota resets. */
  ring?: DateString
  max?: DateString
  onPick?: (date: DateString) => void
  /** Leaves room for the longest month, so turning the page moves nothing below it. */
  sixWeeks?: boolean
}) {
  const { color } = useTheme()
  const grid = monthGrid(month)
  const weeks = Array.from({ length: grid.length / 7 }, (_, w) => grid.slice(w * 7, w * 7 + 7))
  return (
    <View>
      <View className="flex-row pb-1">
        {dayLetters().map((letter, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: two days share a letter
          <View key={i} className="flex-1">
            <Text variant="caption" tone="ink3" center>
              {letter}
            </Text>
          </View>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0]?.date} className="flex-row">
          {week.map(({ date, inMonth }) => {
            const mark = marks?.get(date)
            const off = Boolean(max && date > max)
            const isSelected = selected === date
            const isToday = date === today
            const ink = isSelected
              ? color['on-cta']
              : mark
                ? INK
                : !inMonth || off
                  ? color.ink4
                  : color.ink
            return (
              <Press
                key={date}
                feel="tick"
                disabled={!onPick || off}
                onPress={() => onPick?.(date)}
                accessibilityLabel={[longDate(date), mark?.label].filter(Boolean).join(', ')}
                accessibilityState={{ selected: isSelected, disabled: off }}
                className="flex-1 items-center py-[5px] active:scale-100"
              >
                <View
                  className="h-9 w-9 items-center justify-center overflow-hidden rounded-xl"
                  style={{
                    backgroundColor: isSelected ? color.cta : mark ? color.fill : 'transparent',
                    borderWidth:
                      (isToday && !isSelected) || ring === date ? (isToday ? 2 : 1.5) : 0,
                    borderColor: isToday ? color.ink : color.ink4,
                  }}
                >
                  {mark && !isSelected ? (
                    <View
                      style={{
                        position: 'absolute',
                        left: 0,
                        right: 0,
                        bottom: 0,
                        height: `${Math.max(12, Math.min(100, mark.fill * 100))}%`,
                        backgroundColor: YELLOW,
                      }}
                    />
                  ) : null}
                  <Text
                    color={ink}
                    maxFontSizeMultiplier={1.1}
                    style={{
                      fontFamily: mark || isSelected ? fonts.bold : fonts.text,
                      fontSize: 15,
                      lineHeight: 19,
                    }}
                  >
                    {String(+date.slice(8, 10))}
                  </Text>
                </View>
                {marks ? (
                  <Text
                    tone="ink2"
                    maxFontSizeMultiplier={1}
                    style={{ fontFamily: fonts.narrowBold, fontSize: 11, lineHeight: 14 }}
                  >
                    {mark?.label ?? ' '}
                  </Text>
                ) : null}
              </Press>
            )
          })}
        </View>
      ))}
      {sixWeeks
        ? Array.from({ length: 6 - weeks.length }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: an empty week is only its place
            <View key={i} className="py-[5px]">
              <View className="h-9" />
            </View>
          ))
        : null}
    </View>
  )
}
