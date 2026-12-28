import { useState } from 'react'
import { type DimensionValue, useWindowDimensions, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { useTheme } from '@/theme'
import { useFace } from './face'

export interface TickRun {
  count: number
  color: string
}

const line = (x: number, height: number, inset: number) =>
  `M${x.toFixed(2)} ${inset}V${height - inset}`

/**
 * The mark that does the measuring. A row of ticks where each one stands for a
 * fixed amount: how far along, what it is made of, or how much is left.
 *
 * One drawing with a path for each colour, so a screen of these is a handful of
 * shapes and not three hundred views.
 */
export function Ticks({
  runs,
  total,
  height = 26,
  stroke = 3,
  gapAfter,
  offColor,
  width,
  label,
}: {
  /** Coloured stretches from the left. Whatever is left over is unlit. */
  runs: readonly TickRun[]
  total: number
  height?: number
  stroke?: number
  /** Leaves a space after these ticks, to group them: one group for each fill. */
  gapAfter?: readonly number[]
  offColor?: string
  width?: DimensionValue
  label?: string
}) {
  const { color } = useTheme()
  const face = useFace()
  const window = useWindowDimensions()
  // A guess from the screen, so the first frame is already drawn about right.
  const [measured, setMeasured] = useState(Math.min(window.width, 600) - 76)
  const gaps = gapAfter ?? []
  const GAP = 1.4
  const slots = total - 1 + gaps.length * GAP
  const step = (measured - stroke) / Math.max(1, slots)
  const xs: number[] = []
  let at = stroke / 2
  for (let i = 0; i < total; i += 1) {
    xs.push(at)
    at += step * (gaps.includes(i + 1) ? 1 + GAP : 1)
  }
  let used = 0
  const paths = runs.map((run) => {
    const d = xs
      .slice(used, used + run.count)
      .map((x) => line(x, height, stroke / 2))
      .join('')
    used += run.count
    return { d, color: run.color }
  })
  const rest = xs
    .slice(used)
    .map((x) => line(x, height, stroke / 2))
    .join('')
  return (
    <View
      style={{ height, width: width ?? '100%' }}
      onLayout={(event) => setMeasured(event.nativeEvent.layout.width)}
      accessible={Boolean(label)}
      accessibilityLabel={label}
      accessibilityRole={label ? 'image' : undefined}
    >
      <Svg width={measured} height={height}>
        {rest ? (
          <Path
            d={rest}
            stroke={offColor ?? face?.off ?? color['tick-off']}
            strokeWidth={stroke}
            strokeLinecap="round"
          />
        ) : null}
        {paths.map((path, i) =>
          path.d ? (
            <Path
              // biome-ignore lint/suspicious/noArrayIndexKey: the runs are in a fixed order
              key={i}
              d={path.d}
              stroke={path.color}
              strokeWidth={stroke}
              strokeLinecap="round"
            />
          ) : null,
        )}
      </Svg>
    </View>
  )
}

/** How far along: fifty ticks from one service to the next. */
export function Progress({
  value,
  total = 50,
  color: colorProp,
  height,
  label,
}: {
  /** 0 to 1. Past 1 is full. */
  value: number
  total?: number
  color?: string
  height?: number
  label?: string
}) {
  const { color } = useTheme()
  const face = useFace()
  const clamped = Math.max(0, Math.min(1, value))
  // Something started always shows one tick, and only something finished shows all.
  const count =
    clamped <= 0
      ? 0
      : clamped >= 1
        ? total
        : Math.min(total - 1, Math.max(1, Math.round(clamped * total)))
  return (
    <Ticks
      total={total}
      height={height}
      label={label}
      runs={[{ count, color: colorProp ?? face?.on ?? color.tick }]}
    />
  )
}
