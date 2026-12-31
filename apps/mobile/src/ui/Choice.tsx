import { Image } from 'expo-image'
import { Children, type ComponentRef, type ReactNode, useCallback, useEffect, useRef } from 'react'
import { ScrollView, View } from 'react-native'
import { useTheme } from '@/theme'
import { cn } from './cn'
import { useFace } from './face'
import { Icon, type IconName } from './Icon'
import { Press } from './Press'
import { Text } from './Text'

/** A filter or a quick amount. Chosen ones turn to ink. */
export function Chip({
  title,
  on,
  icon,
  onPress,
  look = 'card',
  ticked,
}: {
  title: string
  on?: boolean
  icon?: IconName
  onPress: () => void
  look?: 'card' | 'inset'
  /** For a set where several can be chosen: shows a tick instead of only colour. */
  ticked?: boolean
}) {
  const { color } = useTheme()
  const face = useFace()
  const ink = on ? color['on-cta'] : (face?.ink ?? color.ink)
  const shown = ticked && on ? 'check-bold' : icon
  return (
    <Press
      feel="tick"
      onPress={onPress}
      accessibilityState={{ selected: Boolean(on) }}
      accessibilityLabel={title}
      className="flex-row items-center gap-1.5 rounded-full px-3.5"
      style={{
        height: 38,
        backgroundColor: on
          ? color.cta
          : (face?.chip ?? (look === 'inset' ? color.inset : color.card)),
      }}
    >
      {shown ? <Icon name={shown} size={16} color={ink} /> : null}
      <Text variant="small" color={ink} maxFontSizeMultiplier={1.15}>
        {title}
      </Text>
    </Press>
  )
}

/** Chips in one line that slides under the edge of the screen. `at` is kept in view. */
export function ChipScroll({ children, at }: { children: ReactNode; at?: number }) {
  const line = useRef<ComponentRef<typeof ScrollView>>(null)
  const starts = useRef<number[]>([])
  const show = useCallback((x: number | undefined) => {
    // Leaves some of the chip before it showing, so it is clear there is one.
    if (x !== undefined) line.current?.scrollTo({ x: Math.max(0, x - 64), animated: true })
  }, [])
  useEffect(() => {
    if (at !== undefined) show(starts.current[at])
  }, [at, show])
  return (
    <ScrollView
      ref={line}
      horizontal
      showsHorizontalScrollIndicator={false}
      className="-mx-gutter grow-0"
      contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}
      keyboardShouldPersistTaps="handled"
    >
      {at === undefined
        ? children
        : Children.toArray(children).map((child, i) => (
            <View
              // biome-ignore lint/suspicious/noArrayIndexKey: the chips are in a fixed order
              key={i}
              onLayout={(event) => {
                const { x } = event.nativeEvent.layout
                starts.current[i] = x
                // It was not placed yet, or a chip before it came or went.
                if (i === at) show(x)
              }}
            >
              {child}
            </View>
          ))}
    </ScrollView>
  )
}

export const ChipWrap = ({ children }: { children: ReactNode }) => (
  <View className="flex-row flex-wrap gap-2">{children}</View>
)

/** Two or three ways of doing the same thing. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
}: {
  options: readonly { value: T; title: string; icon?: IconName }[]
  value: T
  onChange: (value: T) => void
  size?: 'md' | 'sm'
}) {
  const { color } = useTheme()
  const height = size === 'md' ? 38 : 30
  return (
    <View
      accessibilityRole="tablist"
      className="flex-row rounded-full"
      style={{ padding: size === 'md' ? 4 : 3, gap: 2, backgroundColor: color.fill }}
    >
      {options.map((option) => {
        const on = option.value === value
        return (
          <Press
            key={option.value}
            feel="tick"
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={option.title}
            onPress={() => onChange(option.value)}
            className={cn(
              'flex-row items-center justify-center gap-1.5 rounded-full px-3',
              size === 'md' && 'flex-1',
            )}
            style={{ height, backgroundColor: on ? color.raised : 'transparent' }}
          >
            {option.icon ? (
              <Icon name={option.icon} size={19} color={on ? color.ink : color.ink2} />
            ) : null}
            <Text
              variant="small"
              color={on ? color.ink : color.ink2}
              numberOfLines={1}
              maxFontSizeMultiplier={1.15}
            >
              {option.title}
            </Text>
          </Press>
        )
      })}
    </View>
  )
}

export function Toggle({
  on,
  onChange,
  label,
}: {
  on: boolean
  onChange: (on: boolean) => void
  label: string
}) {
  const { color, scheme } = useTheme()
  const lit = scheme === 'dark' ? color.yellow : color.ink
  return (
    <Press
      feel="tick"
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      onPress={() => onChange(!on)}
      hitSlop={8}
      className="justify-center rounded-full"
      style={{ width: 52, height: 32, padding: 3, backgroundColor: on ? lit : color.ink4 }}
    >
      <View
        className="rounded-full"
        style={{
          width: 26,
          height: 26,
          backgroundColor: on && scheme === 'dark' ? '#15181D' : '#FFFFFF',
          alignSelf: on ? 'flex-end' : 'flex-start',
        }}
      />
    </Press>
  )
}

/** The filled ring beside one of a few options. */
export function Radio({ on }: { on: boolean }) {
  const { color } = useTheme()
  return (
    <View
      className="rounded-full"
      style={{
        width: 26,
        height: 26,
        borderWidth: on ? 8 : 2.5,
        borderColor: on ? color.ink : color.ink4,
        backgroundColor: color.card,
      }}
    />
  )
}

/** A big square choice with a picture on it, such as what was done or how it was washed. */
export function OptionTile({
  title,
  detail,
  icon,
  on,
  onPress,
  accent,
}: {
  title: string
  detail?: string | null
  icon?: IconName
  on: boolean
  onPress: () => void
  /** Fills with this when chosen, instead of ink. */
  accent?: { background: string; ink: string }
}) {
  const { color } = useTheme()
  const fill = on ? (accent?.background ?? color.cta) : color.card
  const ink = on ? (accent?.ink ?? color['on-cta']) : color.ink
  return (
    <Press
      feel="tick"
      onPress={onPress}
      accessibilityState={{ selected: on }}
      accessibilityLabel={[title, detail].filter(Boolean).join(', ')}
      className="min-w-0 flex-1 justify-between rounded-[22px] p-3.5"
      style={{ minHeight: 102, backgroundColor: fill }}
    >
      <View className="flex-row items-start justify-between">
        {icon ? <Icon name={icon} size={24} color={ink} /> : null}
        {on ? <Icon name="check-circle-fill" size={20} color={ink} /> : null}
      </View>
      <View className="pt-2">
        <Text variant="small" color={ink} numberOfLines={2}>
          {title}
        </Text>
        {detail ? (
          <Text variant="caption" color={ink} style={{ opacity: 0.72 }} numberOfLines={1}>
            {detail}
          </Text>
        ) : null}
      </View>
    </Press>
  )
}

/** A choice shown as a picture of what it does, with its name under it. */
export function PictureTile({
  title,
  picture,
  waiting,
  locked,
  on,
  onPress,
}: {
  title: string
  /** Null while it is being drawn. */
  picture: string | null
  /** Stands in for it until then. */
  waiting: IconName
  /** Can be tried and not kept, without Pro. */
  locked?: boolean
  on: boolean
  onPress: () => void
}) {
  const { color } = useTheme()
  return (
    <Press
      feel="tick"
      onPress={onPress}
      accessibilityState={{ selected: on }}
      accessibilityLabel={locked ? `${title}, Pro` : title}
      className="overflow-hidden rounded-[20px] bg-card"
      style={{ borderWidth: 3, borderColor: on ? color.ink : color.card }}
    >
      {/* Lighter than the tile at night, or black on a vehicle would not show. */}
      <View
        className="items-center justify-center"
        style={{ width: '100%', aspectRatio: 1.6, backgroundColor: color.raised }}
      >
        {picture ? (
          <Image
            source={{ uri: picture }}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            transition={120}
            accessible={false}
          />
        ) : (
          <Icon name={waiting} size={40} color={color.ink4} />
        )}
      </View>
      <View className="flex-row items-center justify-center gap-1 px-1 pt-[3px] pb-[7px]">
        <Text
          variant="caption"
          color={on ? color.ink : color.ink2}
          numberOfLines={1}
          maxFontSizeMultiplier={1.15}
          style={{ flexShrink: 1 }}
        >
          {title}
        </Text>
        {locked ? <Icon name="lock-simple-fill" size={11} tone="ink3" /> : null}
      </View>
    </Press>
  )
}

/** Lays option tiles out in rows of `columns`, keeping the last row's tiles the same width. */
export function TileGrid({ columns = 3, children }: { columns?: number; children: ReactNode[] }) {
  const items = children.filter(Boolean)
  const rows = Array.from({ length: Math.ceil(items.length / columns) }, (_, r) =>
    items.slice(r * columns, r * columns + columns),
  )
  return (
    <View className="gap-2.5">
      {rows.map((row, r) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: rows have no identity of their own
        <View key={r} className="flex-row gap-2.5">
          {/* Every cell is the same box, filled or not, so a last row lines up. */}
          {Array.from({ length: columns }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a cell is its position
            <View key={i} className="flex-1">
              {row[i]}
            </View>
          ))}
        </View>
      ))}
    </View>
  )
}

/** Colours to choose one of. */
export const Swatches = ({ children }: { children: ReactNode }) => (
  <View className="flex-row flex-wrap gap-x-3 gap-y-3">{children}</View>
)

export function Swatch({
  color: fill,
  label,
  on,
  onPress,
  size = 50,
  icon,
}: {
  color: string
  label: string
  on: boolean
  onPress: () => void
  size?: number
  /** For a colour that is somebody else's to change. */
  icon?: { name: IconName; color: string }
}) {
  const { color } = useTheme()
  return (
    <Press
      feel="tick"
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      className="items-center justify-center rounded-full"
      style={{ width: size, height: size, borderWidth: on ? 3 : 0, borderColor: color.ink }}
    >
      <View
        className="items-center justify-center rounded-full"
        style={{
          width: size - (on ? 12 : 2),
          height: size - (on ? 12 : 2),
          backgroundColor: fill,
          borderWidth: 1,
          borderColor: color.line,
        }}
      >
        {icon ? <Icon name={icon.name} size={size * 0.44} color={icon.color} /> : null}
      </View>
    </Press>
  )
}
