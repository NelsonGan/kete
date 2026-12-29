import type { ReactNode } from 'react'
import { ActivityIndicator, Image, type ImageSourcePropType, View } from 'react-native'
import { INK, useTheme, YELLOW } from '@/theme'
import { cn } from './cn'
import { useFace } from './face'
import { Icon, type IconName } from './Icon'
import { Press } from './Press'
import { Text } from './Text'

type Look = 'main' | 'quiet' | 'card' | 'yellow' | 'danger' | 'line' | 'face' | 'face-quiet'

const HEIGHT = { lg: 58, md: 48, sm: 38 } as const

function useLook(look: Look): { background: string; ink: string; border?: string } {
  const { color } = useTheme()
  const face = useFace()
  switch (look) {
    case 'quiet':
      return { background: color.fill, ink: color.ink }
    case 'card':
      return { background: color.card, ink: color.ink }
    case 'yellow':
      return { background: YELLOW, ink: INK }
    case 'danger':
      return { background: color.bad, ink: color['on-bad'] }
    case 'line':
      return { background: 'transparent', ink: color.ink, border: color.line }
    case 'face':
      return { background: face?.ink ?? color.cta, ink: face?.panel ?? color['on-cta'] }
    case 'face-quiet':
      return { background: face?.chip ?? color.fill, ink: face?.ink ?? color.ink }
    default:
      return { background: color.cta, ink: color['on-cta'] }
  }
}

/**
 * The main button is ink, so yellow stays rare on screens that already have a
 * yellow panel. One main button to a screen, in the bottom third.
 */
export function Button({
  title,
  onPress,
  look = 'main',
  size = 'lg',
  icon,
  logo,
  badge,
  busy,
  disabled,
  className,
}: {
  title: string
  onPress: () => void
  look?: Look
  size?: keyof typeof HEIGHT
  icon?: IconName
  /** Another app's icon, for a button that opens it. */
  logo?: ImageSourcePropType
  /** A yellow pill at the end, for what the press leads to: "152 L left after". */
  badge?: string | null
  busy?: boolean
  disabled?: boolean
  className?: string
}) {
  const { color } = useTheme()
  const { background, ink, border } = useLook(look)
  const off = disabled && !busy
  const height = HEIGHT[size]
  return (
    <Press
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityLabel={badge ? `${title}. ${badge}` : title}
      accessibilityState={{ disabled: Boolean(disabled || busy), busy: Boolean(busy) }}
      className={cn(
        'flex-row items-center justify-center gap-2',
        size === 'lg' ? 'px-6' : size === 'md' ? 'px-5' : 'px-4',
        badge && 'justify-between pr-2.5',
        className,
      )}
      style={{
        minHeight: height,
        borderRadius: height / 2,
        backgroundColor: off ? color.fill : background,
        borderWidth: border ? 1.5 : 0,
        borderColor: border,
      }}
    >
      {busy ? (
        <ActivityIndicator color={ink} />
      ) : (
        <View className="shrink flex-row items-center gap-2">
          {icon ? (
            <Icon name={icon} size={size === 'sm' ? 17 : 21} color={off ? color.ink3 : ink} />
          ) : null}
          {logo ? (
            <Image
              source={logo}
              accessible={false}
              style={{ width: 24, height: 24, borderRadius: 6 }}
            />
          ) : null}
          <Text
            variant={size === 'sm' ? 'small' : 'label'}
            color={off ? color.ink3 : ink}
            numberOfLines={1}
            style={{ flexShrink: 1 }}
          >
            {title}
          </Text>
        </View>
      )}
      {badge && !busy ? (
        <View
          className="justify-center rounded-full px-3.5"
          style={{ height: height - 18, backgroundColor: off ? color.card : YELLOW }}
        >
          <Text variant="small" color={off ? color.ink3 : INK} numberOfLines={1}>
            {badge}
          </Text>
        </View>
      ) : null}
    </Press>
  )
}

/** The round buttons in a screen's top corners. */
export function RoundButton({
  icon,
  label,
  onPress,
  look = 'card',
  dot,
  disabled,
  size = 44,
}: {
  icon: IconName
  label: string
  onPress: () => void
  look?: 'card' | 'quiet' | 'yellow'
  /** Something is waiting behind it. */
  dot?: boolean
  disabled?: boolean
  size?: number
}) {
  const { color } = useTheme()
  const face = useFace()
  const background =
    look === 'yellow' ? YELLOW : face ? face.chip : look === 'quiet' ? color.fill : color.card
  const ink = look === 'yellow' ? INK : (face?.ink ?? color.ink)
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      hitSlop={6}
      className={cn('items-center justify-center', disabled && 'opacity-40')}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: background }}
    >
      <Icon name={icon} size={size > 50 ? 26 : 21} color={ink} />
      {dot ? (
        <View
          className="absolute rounded-full"
          style={{
            right: 9,
            top: 8,
            width: 12,
            height: 12,
            backgroundColor: color.bad,
            borderWidth: 2,
            borderColor: face?.panel ?? color.card,
          }}
        />
      ) : null}
    </Press>
  )
}

/** Side by side at the foot of a screen. */
export const ButtonRow = ({ children }: { children: ReactNode }) => (
  <View className="flex-row items-center gap-2.5">{children}</View>
)
