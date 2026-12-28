import { useEffect, useMemo, useRef, useState } from 'react'
import { View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDecay,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import { scheduleOnRN } from 'react-native-worklets'
import { haptic } from '@/lib/haptics'
import { useTheme } from '@/theme'
import { Text } from './Text'

const STEP = 10
const HEIGHT = 64
/** Ticks drawn at a time on each side of the marker. */
const CHUNK = 60

/**
 * What you enter, by sliding it. One tick is one unit: a light tap in the hand for
 * each, a firmer one every ten.
 *
 * It moves the number and shows it, and never holds it: typing the amount or
 * pressing a chip moves the ruler to match.
 */
export function Ruler({
  value,
  onChange,
  min = 0,
  max,
  major = 10,
  label,
  format = String,
}: {
  value: number
  onChange: (value: number) => void
  min?: number
  max: number
  /** A labelled long tick every this many. */
  major?: number
  label: string
  format?: (value: number) => string
}) {
  const { color } = useTheme()
  const [width, setWidth] = useState(340)
  const x = useSharedValue((min - value) * STEP)
  const start = useSharedValue(0)
  const dragging = useSharedValue(false)
  const sent = useRef(value)
  const lowest = (min - max) * STEP

  const report = (next: number) => {
    if (next === sent.current) return
    sent.current = next
    if (next % major === 0) haptic.firm()
    else haptic.tick()
    onChange(next)
  }

  useEffect(() => {
    if (value === sent.current) return
    sent.current = value
    x.value = withTiming((min - Math.max(min, Math.min(max, value))) * STEP, {
      duration: 260,
      easing: Easing.out(Easing.cubic),
    })
  }, [value, min, max, x])

  useAnimatedReaction(
    () => Math.round(-x.value / STEP) + min,
    (now, before) => {
      if (dragging.value && now !== before) scheduleOnRN(report, now)
    },
  )

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-6, 6])
        .failOffsetY([-14, 14])
        .onStart(() => {
          // Caught in the middle of a slide: end it here, before measuring from here.
          cancelAnimation(x)
          dragging.value = true
          start.value = x.value
        })
        .onUpdate((event) => {
          x.value = Math.max(lowest, Math.min(0, start.value + event.translationX))
        })
        .onEnd((event) => {
          x.value = withDecay(
            { velocity: event.velocityX, clamp: [lowest, 0], deceleration: 0.994 },
            (finished) => {
              if (!finished) return
              x.value = withTiming(
                Math.round(x.value / STEP) * STEP,
                { duration: 120 },
                (settled) => {
                  if (settled) dragging.value = false
                },
              )
            },
          )
        }),
    [dragging, start, x, lowest],
  )

  const sliding = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }))
  // Only the stretch around the value is drawn, and the next one before it is
  // needed: a ruler for a car's price would otherwise be a picture a mile wide.
  const from = Math.max(min, Math.floor((value - min) / CHUNK) * CHUNK + min - CHUNK)
  const to = Math.min(max, from + CHUNK * 3)
  const { minor, long, labels } = useMemo(() => {
    let small = ''
    let tall = ''
    const marks: number[] = []
    for (let v = from; v <= to; v += 1) {
      const at = (v - from) * STEP + 2
      if (v % major === 0) {
        tall += `M${at} 2V32`
        marks.push(v)
      } else small += `M${at} 6V24`
    }
    return { minor: small, long: tall, labels: marks }
  }, [from, to, major])

  return (
    <GestureDetector gesture={pan}>
      <View
        style={{ height: HEIGHT, overflow: 'hidden' }}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: format(value) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => {
          const by = event.nativeEvent.actionName === 'increment' ? 1 : -1
          onChange(Math.max(min, Math.min(max, value + by)))
        }}
      >
        <Animated.View style={[{ position: 'absolute', left: width / 2 - 2, top: 14 }, sliding]}>
          <Svg
            width={(to - from) * STEP + 4}
            height={36}
            style={{ position: 'absolute', left: (from - min) * STEP }}
          >
            <Path d={minor} stroke={color.ink4} strokeWidth={2.4} strokeLinecap="round" />
            <Path d={long} stroke={color.ink} strokeWidth={3} strokeLinecap="round" />
          </Svg>
          {labels.map((v) => (
            <View
              key={v}
              style={{ position: 'absolute', top: 35, left: (v - min) * STEP - 28, width: 60 }}
            >
              <Text variant="scale" tone="ink2" center maxFontSizeMultiplier={1}>
                {format(v)}
              </Text>
            </View>
          ))}
        </Animated.View>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: width / 2 - 2,
            top: 2,
            width: 4,
            height: 44,
            borderRadius: 2,
            backgroundColor: color.ink,
          }}
        >
          <View
            style={{
              position: 'absolute',
              left: -4,
              top: -1,
              width: 12,
              height: 12,
              borderRadius: 6,
              backgroundColor: color.ink,
            }}
          />
        </View>
      </View>
    </GestureDetector>
  )
}
