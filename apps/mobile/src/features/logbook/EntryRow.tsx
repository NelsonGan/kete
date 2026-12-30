import { dateOf, type Entry, formatAmount, formatKm, groupOf } from '@kete/shared'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useWords } from '@/features/words'
import { listDate } from '@/lib/dates'
import { useTheme } from '@/theme'
import { Icon, Press, RowAmount, Text, Tile } from '@/ui'

const ENTRY_ROW = 88

/** One thing that happened, hung off the odometer at the place it happened. */
export const EntryRow = memo(function EntryRow({
  entry,
  km,
  guessed,
  note,
  noteTone = 'ink2',
  onPress,
}: {
  entry: Entry
  km: number | null
  guessed: boolean
  note: string | null
  noteTone?: 'ink2' | 'ok' | 'yellow-text'
  onPress: (entry: Entry) => void
}) {
  const { t } = useTranslation()
  const { color } = useTheme()
  const words = useWords()
  const { title, detail } = words.entry(entry)
  // A toll with no name is already called "Toll", so it is not said twice.
  const under = note ?? detail ?? t(`kinds.${entry.kind}`)
  const second = under === title ? null : under
  const ticks = [-36, -27, -18, -9, 0, 9, 18, 27, 36]
  return (
    <Press
      onPress={() => onPress(entry)}
      accessibilityLabel={[
        title,
        second,
        formatAmount(entry.amount_sen),
        listDate(dateOf(entry.at)),
      ]
        .filter(Boolean)
        .join(', ')}
      className="flex-row items-center pr-5"
      style={{ height: ENTRY_ROW }}
    >
      <View
        style={{ width: 88, height: ENTRY_ROW }}
        importantForAccessibility="no-hide-descendants"
      >
        {ticks.map((y) => (
          <View
            key={y}
            style={{
              position: 'absolute',
              right: 12,
              top: ENTRY_ROW / 2 + y - 1.4,
              width: y === 0 ? 24 : 11,
              height: 2.8,
              borderRadius: 2,
              backgroundColor: y === 0 ? color.tick : color['tick-off'],
            }}
          />
        ))}
        {km !== null ? (
          <View style={{ position: 'absolute', right: 40, top: ENTRY_ROW / 2 - 9 }}>
            <Text variant="scale" tone={guessed ? 'ink3' : 'ink'} maxFontSizeMultiplier={1}>
              {formatKm(km)}
            </Text>
          </View>
        ) : null}
      </View>
      <Tile
        group={groupOf(entry.kind) ?? undefined}
        icon={
          entry.kind === 'charge'
            ? 'lightning-fill'
            : entry.kind === 'odometer'
              ? 'gauge-fill'
              : entry.kind === 'work'
                ? 'briefcase-fill'
                : entry.kind === 'parking'
                  ? 'letter-circle-p-fill'
                  : undefined
        }
      />
      <View className="min-w-0 flex-1 px-3">
        <Text variant="label" numberOfLines={1}>
          {title}
        </Text>
        {second ? (
          <View className="flex-row items-center gap-1">
            {noteTone === 'yellow-text' ? (
              <Icon name="warning-fill" size={15} tone="yellow-text" />
            ) : null}
            <Text variant="support" tone={noteTone} numberOfLines={1} style={{ flexShrink: 1 }}>
              {second}
            </Text>
          </View>
        ) : null}
      </View>
      <RowAmount
        amount={groupOf(entry.kind) === null ? '' : formatAmount(entry.amount_sen)}
        detail={listDate(dateOf(entry.at))}
      />
    </Press>
  )
})
