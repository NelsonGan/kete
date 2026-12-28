import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Line, Path } from 'react-native-svg'
import { fonts, useTheme } from '@/theme'
import { OffFace } from './face'
import { Text } from './Text'

const TOOTH = 7

/** Receipt paper: a clean top, a torn bottom, and narrow figures. */
export function Paper({ children, className }: { children: ReactNode; className?: string }) {
  const { color } = useTheme()
  const [width, setWidth] = useState(0)
  const teeth = Math.max(1, Math.round(width / (TOOTH * 2)))
  const step = width / teeth / 2
  let edge = 'M0 0'
  for (let i = 0; i < teeth; i += 1)
    edge += `L${(i * 2 + 1) * step} ${TOOTH}L${(i + 1) * 2 * step} 0`
  return (
    <OffFace>
      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        <View className={className ?? 'px-6 pt-6 pb-5'} style={{ backgroundColor: color.paper }}>
          {children}
        </View>
        {width ? (
          <Svg width={width} height={TOOTH} style={{ marginTop: -0.5 }}>
            <Path d={`${edge}Z`} fill={color.paper} />
          </Svg>
        ) : null}
      </View>
    </OffFace>
  )
}

export function Dashes() {
  const { color } = useTheme()
  return (
    <View className="py-3.5">
      <Svg width="100%" height={2}>
        <Line
          x1="0"
          y1="1"
          x2="100%"
          y2="1"
          stroke={color['paper-ink2']}
          strokeOpacity={0.5}
          strokeWidth={1.5}
          strokeDasharray="5 5"
        />
      </Svg>
    </View>
  )
}

export function PaperLine({
  title,
  value,
  strong,
  struck,
}: {
  title: string
  value: string
  strong?: boolean
  struck?: boolean
}) {
  const { color } = useTheme()
  const size = strong ? 25 : 16
  const style = {
    fontFamily: strong ? fonts.narrowBold : fonts.narrow,
    fontSize: size,
    lineHeight: size * 1.5,
  }
  return (
    <View className="flex-row items-baseline justify-between gap-4">
      <Text color={color['paper-ink']} style={[style, { flexShrink: 1 }]} numberOfLines={2}>
        {title}
      </Text>
      <Text
        color={struck ? color['paper-ink2'] : color['paper-ink']}
        style={[style, struck && { textDecorationLine: 'line-through' }]}
      >
        {value}
      </Text>
    </View>
  )
}

/** Bars from an id, so every receipt has its own. Decoration: nothing reads it. */
export function Barcode({ seed, height = 50 }: { seed: string; height?: number }) {
  const { color } = useTheme()
  let x = 0
  let d = ''
  for (let i = 0; i < 64; i += 1) {
    const code = seed.charCodeAt(i % seed.length) + i * 7
    const thick = 1 + (code % 3)
    d += `M${x} 0h${thick}v${height}h${-thick}Z`
    x += thick + 1 + ((code >> 2) % 3)
  }
  return (
    <View className="pt-4" importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height={height} viewBox={`0 0 ${x} ${height}`} preserveAspectRatio="none">
        <Path d={d} fill={color['paper-ink']} />
      </Svg>
    </View>
  )
}

/** A receipt feeding out of its slot. One of the four things in the app that move. */
export function Printer({ children }: { children: ReactNode }) {
  const still = useReducedMotion()
  const [height, setHeight] = useState(0)
  const out = useSharedValue(still ? 1 : 0)
  useEffect(() => {
    if (height && !still)
      out.value = withTiming(1, { duration: 1600, easing: Easing.bezier(0.3, 0.7, 0.2, 1) })
  }, [height, still, out])
  const feeding = useAnimatedStyle(() => ({
    transform: [{ translateY: height ? (out.value - 1) * height : -2000 }],
  }))
  return (
    <View>
      <View className="h-[26px] rounded-full" style={{ backgroundColor: '#15181D' }} />
      <View className="overflow-hidden px-[22px]" style={{ marginTop: -14 }}>
        <Animated.View
          onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
          style={feeding}
        >
          {children}
        </Animated.View>
      </View>
    </View>
  )
}

/** A workshop's own stamp on a finished job. */
export function Stamp({ title, detail }: { title: string; detail: string }) {
  const red = '#C22A1B'
  return (
    <View
      className="items-center rounded-[9px] px-3 py-1"
      style={{ borderWidth: 3, borderColor: red, transform: [{ rotate: '-9deg' }], opacity: 0.88 }}
    >
      <Text
        color={red}
        style={{ fontFamily: fonts.wide, fontSize: 20, lineHeight: 24, letterSpacing: 0.8 }}
      >
        {title}
      </Text>
      <Text color={red} style={{ fontFamily: fonts.bold, fontSize: 11.5, lineHeight: 14 }}>
        {detail}
      </Text>
    </View>
  )
}
