import { useEffect } from 'react'
import { View } from 'react-native'
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { useToneColor } from './Text'

function Tick({
  index,
  clock,
  color,
}: {
  index: number
  clock: SharedValue<number>
  color: string
}) {
  const style = useAnimatedStyle(() => {
    const phase = (clock.value - index * 0.1 + 1) % 1
    return { opacity: phase < 0.4 ? 0.25 + (1 - Math.abs(phase - 0.2) / 0.2) * 0.75 : 0.25 }
  })
  return (
    <Animated.View
      style={[{ width: 3, height: 18, borderRadius: 2, backgroundColor: color }, style]}
    />
  )
}

/** Six ticks lighting up in turn, for the rare wait. */
export function Loader({ label }: { label: string }) {
  const color = useToneColor('ink')
  const still = useReducedMotion()
  const clock = useSharedValue(0)
  useEffect(() => {
    if (!still)
      clock.value = withRepeat(withTiming(1, { duration: 1000, easing: Easing.linear }), -1)
  }, [clock, still])
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      className="flex-row items-center justify-center gap-1"
    >
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Tick key={i} index={i} clock={clock} color={color} />
      ))}
    </View>
  )
}
