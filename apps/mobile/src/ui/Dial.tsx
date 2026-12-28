import { type ReactNode, useEffect, useMemo } from 'react'
import { View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Circle, Path } from 'react-native-svg'
import { useTheme } from '@/theme'
import { useFace } from './face'
import { Text } from './Text'

export interface DialLabel {
  /** Where on the scale, 0 to 1. */
  at: number
  text: string
}

/** Up from zero and past the mark once, like switching the ignition on. */
const SWEEP = { duration: 1300, easing: Easing.bezier(0.2, 1.25, 0.35, 1) }

const point = (cx: number, cy: number, radius: number, angle: number) => {
  const rad = (angle * Math.PI) / 180
  return `${(cx + radius * Math.cos(rad)).toFixed(1)} ${(cy + radius * Math.sin(rad)).toFixed(1)}`
}

function useNeedle(value: number, from: number, sweep: number, animate: boolean) {
  const still = useReducedMotion()
  const turn = useSharedValue(animate && !still ? 0 : value)
  useEffect(() => {
    turn.value = animate && !still ? withTiming(value, SWEEP) : value
  }, [value, animate, still, turn])
  return useAnimatedStyle(() => ({ transform: [{ rotate: `${from + turn.value * sweep}deg` }] }))
}

interface TickSet {
  on: string
  off: string
}

function arc(o: {
  cx: number
  cy: number
  radius: number
  start: number
  sweep: number
  ticks: number
  value: number
  long: ReadonlySet<number>
  short: number
  tall: number
}): TickSet {
  let on = ''
  let off = ''
  const lit = Math.floor(o.value * o.ticks + 0.001)
  for (let i = 0; i <= o.ticks; i += 1) {
    const angle = o.start + (i / o.ticks) * o.sweep
    const inner = o.radius - (o.long.has(i) ? o.tall : o.short)
    const d = `M${point(o.cx, o.cy, o.radius, angle)}L${point(o.cx, o.cy, inner, angle)}`
    if (i <= lit && o.value > 0) on += d
    else off += d
  }
  return { on, off }
}

/**
 * What is left. Half a turn of ticks with the vehicle standing in for the hub.
 *
 * The scale and the unit change from vehicle to vehicle: litres of quota, percent
 * of battery, kilometres in the tank. The drawing does not.
 */
export function Dial({
  value,
  width,
  ticks = 60,
  long = [0, 0.5, 1],
  labels = [],
  animate = true,
  needle: pointed = true,
  children,
  spoken,
}: {
  /** 0 to 1. */
  value: number
  width: number
  ticks?: number
  /** Longer ticks at these places, for the eye to count from. */
  long?: readonly number[]
  labels?: readonly DialLabel[]
  animate?: boolean
  /** Off where the dial is decoration and points at nothing. */
  needle?: boolean
  /** The vehicle, parked on the baseline. */
  children?: ReactNode
  spoken?: string
}) {
  const face = useFace()
  const { face: paletteOf } = useTheme()
  const palette = face ?? paletteOf('kuning')
  const clamped = Math.max(0, Math.min(1, value))
  const margin = labels.length ? 20 : 4
  const radius = width / 2 - 2
  const cx = width / 2
  const cy = radius + margin
  const { on, off } = useMemo(
    () =>
      arc({
        cx,
        cy,
        radius,
        start: 180,
        sweep: 180,
        ticks,
        value: clamped,
        long: new Set(long.map((l) => Math.round(l * ticks))),
        short: width * 0.038,
        tall: width * 0.066,
      }),
    [cx, cy, radius, ticks, clamped, long, width],
  )
  const needle = useNeedle(clamped, 0, 180, animate)
  const reach = radius - width * 0.082
  return (
    <View
      style={{ width, height: cy + 8 }}
      accessible={Boolean(spoken)}
      accessibilityRole={spoken ? 'image' : undefined}
      accessibilityLabel={spoken}
    >
      <Svg width={width} height={cy + 8} style={{ position: 'absolute' }}>
        <Path d={off} stroke={palette.off} strokeWidth={3} strokeLinecap="round" />
        <Path d={on} stroke={palette.on} strokeWidth={3} strokeLinecap="round" />
      </Svg>
      {labels.map((label) => {
        const angle = ((180 + label.at * 180) * Math.PI) / 180
        return (
          <View
            key={label.text}
            style={{
              position: 'absolute',
              width: 60,
              left: cx + (radius + 13) * Math.cos(angle) - 30,
              top: cy + (radius + 13) * Math.sin(angle) - 9,
            }}
          >
            <Text variant="scale" color={palette.ink2} center maxFontSizeMultiplier={1}>
              {label.text}
            </Text>
          </View>
        )
      })}
      {pointed ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: cx - reach,
              top: cy - reach,
              width: reach * 2,
              height: reach * 2,
            },
            needle,
          ]}
        >
          <Svg width={reach * 2} height={reach * 2}>
            {/* Points at zero, along the baseline to the left. It stops behind the vehicle,
              or it would show again in the gap between the wheels. */}
            <Path
              d={`M${reach * 0.52} ${reach - 2.4}L1.4 ${reach - 1.3}a1.3 1.3 0 0 0 0 2.6L${reach * 0.52} ${reach + 2.4}Z`}
              fill={palette.needle}
            />
          </Svg>
        </Animated.View>
      ) : null}
      <View
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' }}
        pointerEvents="box-none"
      >
        {children}
      </View>
    </View>
  )
}

/** The dial on its own: a quarter turn with the pivot low and right, as on the app icon. */
export function QuarterDial({
  value,
  size,
  ticks = 48,
  long = 12,
  labels = [],
  marker,
  animate = true,
  spoken,
}: {
  value: number
  size: number
  ticks?: number
  /** Every this many ticks is a long one. */
  long?: number
  labels?: readonly DialLabel[]
  /** A mark outside the scale, such as where the trip ends. */
  marker?: number | null
  animate?: boolean
  spoken?: string
}) {
  const face = useFace()
  const { face: paletteOf } = useTheme()
  const palette = face ?? paletteOf('kuning')
  const clamped = Math.max(0, Math.min(1, value))
  const hub = size * 0.055
  const c = size - hub - 14
  const radius = c - 10
  const { on, off } = useMemo(
    () =>
      arc({
        cx: c,
        cy: c,
        radius,
        start: 180,
        sweep: 90,
        ticks,
        value: clamped,
        long: new Set(Array.from({ length: Math.floor(ticks / long) + 1 }, (_, i) => i * long)),
        short: size * 0.05,
        tall: size * 0.09,
      }),
    [c, radius, ticks, clamped, long, size],
  )
  const needle = useNeedle(clamped, 0, 90, animate)
  const reach = radius - size * 0.17
  return (
    <View
      style={{ width: size, height: size }}
      accessible={Boolean(spoken)}
      accessibilityRole={spoken ? 'image' : undefined}
      accessibilityLabel={spoken}
    >
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Path d={off} stroke={palette.off} strokeWidth={3.4} strokeLinecap="round" />
        <Path d={on} stroke={palette.on} strokeWidth={3.4} strokeLinecap="round" />
        {marker != null && marker <= 1 ? (
          <Path
            d={`M${point(c, c, radius + 4, 180 + marker * 90)}L${point(c, c, radius + 9, 180 + marker * 90)}`}
            stroke={palette.ink}
            strokeWidth={7}
            strokeLinecap="round"
          />
        ) : null}
      </Svg>
      {labels.map((label) => {
        const angle = ((180 + label.at * 90) * Math.PI) / 180
        const r = radius - size * 0.15
        return (
          <View
            key={label.text}
            style={{
              position: 'absolute',
              width: 44,
              left: c + r * Math.cos(angle) - 22,
              top: c + r * Math.sin(angle) - 8,
            }}
          >
            <Text variant="scale" color={palette.ink2} center maxFontSizeMultiplier={1}>
              {label.text}
            </Text>
          </View>
        )
      })}
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            left: c - reach,
            top: c - reach,
            width: reach * 2,
            height: reach * 2,
          },
          needle,
        ]}
      >
        <Svg width={reach * 2} height={reach * 2}>
          <Path
            d={`M${reach + hub * 1.9} ${reach - 3.4}L1.5 ${reach - 1.4}a1.4 1.4 0 0 0 0 2.8L${reach + hub * 1.9} ${reach + 3.4}a3.4 3.4 0 0 0 0 -6.800Z`}
            fill={palette.needle}
          />
        </Svg>
      </Animated.View>
      <Svg width={size} height={size} style={{ position: 'absolute' }} pointerEvents="none">
        <Circle cx={c} cy={c} r={hub} fill={palette.needle} />
        <Circle cx={c} cy={c} r={hub * 0.32} fill={palette.hub} />
      </Svg>
    </View>
  )
}
