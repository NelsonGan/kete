import {
  dateOf,
  type Entry,
  type FillFigure,
  type FillUse,
  formatAmount,
  formatKm,
  formatKwh,
  formatLitres,
  formatRm,
  groupOf,
} from '@kete/shared'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { useWindowDimensions, View } from 'react-native'
import { useWords } from '@/features/words'
import { listDate } from '@/lib/dates'
import { joinPhrases } from '@/lib/phrases'
import { useTheme } from '@/theme'
import { Icon, type IconName, Press, RowAmount, Text, Tile, UseTag } from '@/ui'
import { signed } from './figures'

const ENTRY_ROW = 88

/** `14.2`, or `~14.2` when it was worked out from the gauge. */
const written = (figure: FillFigure) => `${figure.estimated ? '~' : ''}${figure.value.toFixed(1)}`

/** What was pumped or charged, `28.03 L` or `43 kWh`. */
const amountIn = (entry: Entry): string | null =>
  entry.kind === 'fuel'
    ? `${formatLitres(entry.detail.litres_ml)} L`
    : entry.kind === 'charge'
      ? `${formatKwh(entry.detail.energy_wh)} kWh`
      : null

interface EntryRowProps {
  entry: Entry
  km: number | null
  guessed: boolean
  /** How far this fill went on a litre, when it can be told. */
  figure: FillFigure | null
  unit: FillUse['unit']
  /** Something wrong with the entry, or why it has no figure. */
  note: string | null
  warn: boolean
  /** Among fills only: the figure leads, and the tile that would be on every row goes. */
  fills: boolean
  onPress: (entry: Entry) => void
}

/** One thing that happened, hung off the odometer at the place it happened. */
export const EntryRow = memo(function EntryRow(props: EntryRowProps) {
  const { entry, figure, unit, note, fills, onPress } = props
  const { t } = useTranslation()
  const words = useWords()
  const { title, detail } = words.entry(entry)
  const amount = amountIn(entry)
  // Without the name of a place, a charge is already called "Home" or "Fast".
  const under =
    entry.kind === 'charge' && entry.place_name
      ? joinPhrases(amount ?? '', t(`places.${entry.detail.place}`))
      : (amount ?? detail ?? t(`kinds.${entry.kind}`))
  // A toll with no name is already called "Toll", so it is not said twice.
  const second = under === title ? null : under
  const said = figure
    ? [
        [figure.estimated && t('about'), figure.value.toFixed(1), unit].filter(Boolean).join(' '),
        fills ? `${formatKm(figure.km)} km` : null,
        figure.by === 0
          ? null
          : t(figure.by > 0 ? 'logbook.above' : 'logbook.below', {
              by: Math.abs(figure.by).toFixed(1),
            }),
      ]
    : []
  return (
    <Press
      onPress={() => onPress(entry)}
      accessibilityLabel={[
        title,
        second,
        ...said,
        note,
        formatAmount(entry.amount_sen),
        listDate(dateOf(entry.at)),
      ]
        .filter(Boolean)
        .join(', ')}
      className="flex-row items-center pr-5"
      style={{ height: ENTRY_ROW }}
    >
      <Rail km={props.km} guessed={props.guessed} />
      {fills ? (
        <Fill {...props} title={title} />
      ) : (
        <Plain {...props} title={title} second={second} />
      )}
    </Press>
  )
})

/** The odometer down the side, with a long tick where this entry sits. */
function Rail({ km, guessed }: { km: number | null; guessed: boolean }) {
  const { color } = useTheme()
  const ticks = [-36, -27, -18, -9, 0, 9, 18, 27, 36]
  return (
    <View style={{ width: 88, height: ENTRY_ROW }} importantForAccessibility="no-hide-descendants">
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
  )
}

/** An entry among entries of every kind. */
function Plain({
  entry,
  figure,
  unit,
  note,
  warn,
  title,
  second,
}: EntryRowProps & { title: string; second: string | null }) {
  const group = groupOf(entry.kind)
  return (
    <>
      <Tile
        group={group ?? undefined}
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
        {figure ? (
          // On a narrow phone the litres wrap out of sight, and the figure stays whole.
          <View
            className="mt-0.5 flex-row flex-wrap items-center gap-x-2 overflow-hidden"
            style={{ height: 24 }}
          >
            <UseTag mark={figure.mark} title={`${written(figure)} ${unit}`} />
            <View className="justify-center" style={{ height: 24 }}>
              <Text variant="support" tone="ink2" maxFontSizeMultiplier={1.15}>
                {amountIn(entry)}
              </Text>
            </View>
          </View>
        ) : warn && note ? (
          <Warning title={note} />
        ) : second ? (
          <Text variant="support" tone="ink2" numberOfLines={1}>
            {second}
          </Text>
        ) : null}
      </View>
      <RowAmount
        amount={group === null ? '' : formatAmount(entry.amount_sen)}
        detail={listDate(dateOf(entry.at))}
      />
    </>
  )
}

/** A fill among fills. */
function Fill({ entry, figure, unit, note, warn, title }: EntryRowProps & { title: string }) {
  const { fontScale } = useWindowDimensions()
  return (
    <>
      <View className="min-w-0 flex-1 gap-0.5 pr-3">
        <Text variant="label" numberOfLines={1}>
          {title}
        </Text>
        {warn && note ? (
          <Warning title={note} />
        ) : (
          // One line tall. On a narrow phone the distance wraps out of sight, whole.
          <View
            className="flex-row flex-wrap gap-x-3 overflow-hidden"
            style={{ height: Math.ceil(20 * Math.min(Math.max(1, fontScale), 1.35)) }}
          >
            <Fact
              icon={entry.kind === 'charge' ? 'lightning-fill' : 'drop-fill'}
              title={amountIn(entry) ?? ''}
            />
            {figure ? <Fact icon="path-fill" title={`${formatKm(figure.km)} km`} /> : null}
          </View>
        )}
        <Text variant="support" tone="ink2" numberOfLines={1}>
          {joinPhrases(listDate(dateOf(entry.at)), formatRm(entry.amount_sen))}
        </Text>
      </View>
      {figure ? (
        <View className="items-end gap-1">
          {/* Two texts: as one, Android measures it a hair short and breaks it at the slash. */}
          <View className="flex-row items-baseline gap-1">
            <Text variant="fact">{written(figure)}</Text>
            <Text variant="caption" tone="ink3">
              {unit}
            </Text>
          </View>
          {figure.by !== 0 ? <UseTag mark={figure.mark} title={signed(figure.by)} /> : null}
        </View>
      ) : note && !warn ? (
        <Text
          variant="caption"
          tone="ink3"
          numberOfLines={2}
          style={{ maxWidth: 112, textAlign: 'right' }}
        >
          {note}
        </Text>
      ) : null}
    </>
  )
}

function Fact({ icon, title }: { icon: IconName; title: string }) {
  return (
    <View className="flex-row items-center gap-1">
      <Icon name={icon} size={14} tone="ink3" />
      <Text variant="support" numberOfLines={1}>
        {title}
      </Text>
    </View>
  )
}

function Warning({ title }: { title: string }) {
  return (
    <View className="flex-row items-center gap-1">
      <Icon name="warning-fill" size={15} tone="yellow-text" />
      <Text variant="support" tone="yellow-text" numberOfLines={1} style={{ flexShrink: 1 }}>
        {title}
      </Text>
    </View>
  )
}
