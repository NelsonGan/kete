import { ringgit } from '@kete/shared'
import {
  Text as NativeText,
  type TextProps as NativeTextProps,
  Platform,
  type TextStyle,
} from 'react-native'
import { fonts, type Role, useTheme } from '@/theme'
import { useFace } from './face'

/**
 * One family in three widths. Wide looks like the badge on a boot lid and carries
 * numbers and titles. Regular is for anything you read. Narrow is for scales,
 * like the figures on a gauge.
 *
 * The two largest are set tighter than the font's own line, which negative
 * margins take back, so a big number sits as close to its label as it looks.
 */
const VARIANTS = {
  hero: {
    fontFamily: fonts.wide,
    fontSize: 92,
    lineHeight: 104,
    letterSpacing: -5.2,
    marginVertical: -13,
  },
  large: {
    fontFamily: fonts.wide,
    fontSize: 62,
    lineHeight: 70,
    letterSpacing: -3.3,
    marginVertical: -7,
  },
  number: {
    fontFamily: fonts.wide,
    fontSize: 44,
    lineHeight: 50,
    letterSpacing: -2,
    marginVertical: -3,
  },
  title: { fontFamily: fonts.wide, fontSize: 31, lineHeight: 35, letterSpacing: -1.3 },
  heading: { fontFamily: fonts.wide, fontSize: 25, lineHeight: 29, letterSpacing: -0.95 },
  fact: { fontFamily: fonts.wide, fontSize: 20, lineHeight: 24, letterSpacing: -0.6 },
  label: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  body: { fontFamily: fonts.text, fontSize: 16, lineHeight: 23 },
  support: { fontFamily: fonts.text, fontSize: 14.5, lineHeight: 20 },
  small: { fontFamily: fonts.bold, fontSize: 14.5, lineHeight: 20 },
  caption: { fontFamily: fonts.text, fontSize: 13, lineHeight: 17.5 },
  scale: { fontFamily: fonts.narrowBold, fontSize: 13, lineHeight: 16 },
  tab: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 13, letterSpacing: -0.05 },
} as const satisfies Record<string, TextStyle>

export type TextVariant = keyof typeof VARIANTS

/** `ink`, `ink2` and `ink3` follow the panel they are on. The rest are fixed roles. */
export type Tone = 'ink' | 'ink2' | 'ink3' | Exclude<Role, 'ink' | 'ink2' | 'ink3'>

export function useToneColor(tone: Tone): string {
  const { color } = useTheme()
  const face = useFace()
  if (face) {
    if (tone === 'ink') return face.ink
    if (tone === 'ink2' || tone === 'ink3') return face.ink2
  }
  return color[tone]
}

/** Big numbers are already as big as they get. Everything else grows with the phone's setting. */
const GROWTH: Partial<Record<TextVariant, number>> = {
  hero: 1,
  large: 1.05,
  number: 1.1,
  title: 1.2,
  tab: 1.1,
}

interface TextProps extends NativeTextProps {
  variant?: TextVariant
  tone?: Tone
  color?: string
  center?: boolean
}

export function Text({
  variant = 'body',
  tone = 'ink',
  color,
  center,
  style,
  ...props
}: TextProps) {
  const toned = useToneColor(tone)
  return (
    <NativeText
      maxFontSizeMultiplier={GROWTH[variant] ?? 1.35}
      {...props}
      style={[
        VARIANTS[variant],
        { color: color ?? toned },
        center && { textAlign: 'center' },
        style,
      ]}
    />
  )
}

/** How much smaller a unit is than its number, by how large the number is. */
const unitScale = (variant: TextVariant) =>
  variant === 'hero' || variant === 'large' ? 0.37 : variant === 'number' ? 0.45 : 0.62

/**
 * A number with its unit stepping back, so the figure reads first: `152 L`.
 * Read out by a screen reader as one thing.
 */
export function Num({
  value,
  unit,
  before,
  variant = 'fact',
  tone = 'ink',
  color,
  unitColor,
  style,
  ...props
}: Omit<TextProps, 'children'> & {
  value: string
  unit?: string
  /** Set small in front, touching the number: RM. */
  before?: string
  unitColor?: string
}) {
  const quiet = useToneColor('ink3')
  const base = VARIANTS[variant]
  const small = (scale: number): TextStyle => ({
    fontSize: base.fontSize * scale,
    letterSpacing: -0.4,
    color: unitColor ?? quiet,
  })
  // Tight spacing also follows the last figure. Given back after it, or a unit slides
  // under the number, and with no unit the edge of the text cuts the figure off.
  const tight = 'letterSpacing' in base ? -base.letterSpacing : 0
  // Android leaves padding out when it shrinks text to fit, and would drop a figure.
  const room = !unit && Platform.OS === 'ios' ? { paddingRight: tight } : null
  const spoken = [before, value, unit].filter(Boolean).join(' ')
  return (
    <Text
      variant={variant}
      tone={tone}
      color={color}
      accessibilityLabel={spoken}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.6}
      {...props}
      style={[room, style]}
    >
      {before ? <NativeText style={small(0.62)}>{before}</NativeText> : null}
      {value}
      {unit ? (
        // Sen are as large as the RM in front. A word is smaller beside a large number.
        <NativeText style={small(unit.startsWith('.') ? 0.62 : unitScale(variant))}>
          {/* A decimal follows its number. A word stands a little apart, a percent sign less. */}
          {unit.startsWith('.') ? null : (
            <NativeText style={{ letterSpacing: tight }}>
              {unit === '%' ? '\u200a' : '\u2005'}
            </NativeText>
          )}
          {unit}
        </NativeText>
      ) : null}
    </Text>
  )
}

/** Ringgit, with RM touching the number and the sen always there but smaller. */
export function Money({
  sen,
  ...props
}: Omit<Parameters<typeof Num>[0], 'value' | 'unit' | 'before'> & { sen: number }) {
  const parts = ringgit(sen)
  return <Num before={`${parts.sign}RM`} value={parts.rm} unit={`.${parts.sen}`} {...props} />
}
