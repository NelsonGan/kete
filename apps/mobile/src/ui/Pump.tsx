import type { ReactNode } from 'react'
import { View } from 'react-native'
import Svg, { G, Path } from 'react-native-svg'
import { fonts, PUMP } from '@/theme'
import { Press } from './Press'
import { Text } from './Text'

/**
 * A pump's own display: seven-segment digits with the unlit segments just showing,
 * so a new fill is laid out like the machine in front of the driver.
 */
const bar = (x: number, y: number) =>
  `M${x} ${y}l1.55 -1.55H${x + 13.15}l1.55 1.55l-1.55 1.55H${x + 1.55}Z`
const post = (x: number, y: number) =>
  `M${x} ${y}l1.55 1.55V${y + 11.15}l-1.55 1.55l-1.55 -1.55V${y + 1.55}Z`
/** a top, b and c right, d bottom, e and f left, g middle. */
const SEGMENT = {
  a: bar(2.65, 2.1),
  b: post(17.9, 2.65),
  c: post(17.9, 20.65),
  d: bar(2.65, 33.9),
  e: post(2.1, 20.65),
  f: post(2.1, 2.65),
  g: bar(2.65, 18),
}
const LIT: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abged',
  '3': 'abgcd',
  '4': 'fgbc',
  '5': 'afgcd',
  '6': 'afgedc',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
  '-': 'g',
  ' ': '',
}
const ALL = Object.values(SEGMENT).join('')
const DIGIT = 26
const POINT = 7

export function Digits({
  text,
  height,
  color = '#FFFFFF',
  minLength = 0,
}: {
  /** Digits, a point, or spaces for places that stay unlit. */
  text: string
  height: number
  color?: string
  /** Unlit places in front, so the display keeps its width as the number grows. */
  minLength?: number
}) {
  const count = text.replace('.', '').length
  const padded = ' '.repeat(Math.max(0, minLength - count)) + text
  let x = 0
  const cells = [...padded].map((char) => {
    const at = x
    x += char === '.' ? POINT : DIGIT
    return { char, x: at }
  })
  const width = x + 4
  return (
    <Svg
      width={(width / 36) * height}
      height={height}
      viewBox={`0 0 ${width} 36`}
      accessible
      accessibilityLabel={text}
    >
      <G transform="translate(4 0) skewX(-6)">
        {cells.map(({ char, x: at }, i) =>
          char === '.' ? (
            <Path
              // biome-ignore lint/suspicious/noArrayIndexKey: a place on the display is its position
              key={i}
              d={`M${at - 3.4} 32.2h3.4v3.4h-3.4Z`}
              fill={color}
            />
          ) : (
            // biome-ignore lint/suspicious/noArrayIndexKey: a place on the display is its position
            <G key={i} transform={`translate(${at} 0)`}>
              <Path d={ALL} fill={color} opacity={0.065} />
              <Path
                d={[...(LIT[char] ?? '')].map((s) => SEGMENT[s as keyof typeof SEGMENT]).join('')}
                fill={color}
              />
            </G>
          ),
        )}
      </G>
    </Svg>
  )
}

export function PumpPanel({ children }: { children: ReactNode }) {
  return (
    <View
      className="rounded-[30px] px-[22px] py-4"
      style={{ backgroundColor: PUMP, borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)' }}
    >
      {children}
    </View>
  )
}

/** One row of the display. Pressing it types into that row. */
export function PumpRow({
  label,
  value,
  height,
  minLength,
  onPress,
  active,
  spoken,
}: {
  label: string
  value: string
  height: number
  minLength?: number
  onPress?: () => void
  active?: boolean
  spoken?: string
}) {
  return (
    <Press
      onPress={onPress}
      disabled={!onPress}
      feel="tick"
      accessibilityLabel={spoken ?? `${label} ${value}`}
      className="flex-row items-center justify-between py-1.5 active:scale-100"
    >
      <View className="flex-row items-center gap-2">
        {active ? (
          <View className="h-2 w-2 rounded-full" style={{ backgroundColor: '#FFCB05' }} />
        ) : null}
        <Text
          color={active ? '#FFCB05' : 'rgba(255,255,255,0.66)'}
          style={{ fontFamily: fonts.narrowBold, fontSize: 14, lineHeight: 18 }}
        >
          {label}
        </Text>
      </View>
      <Digits text={value} height={height} minLength={minLength} />
    </Press>
  )
}
