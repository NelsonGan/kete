import { useRef, useState } from 'react'
import { View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Svg, { Circle, Line, Path } from 'react-native-svg'
import { haptic } from '@/lib/haptics'
import { type Role, useTheme } from '@/theme'
import { Press } from './Press'
import { Text } from './Text'

interface DashPoint {
  key: string
  label: string
  /** Null for a month with nothing to show. */
  value: number | null
  /** Said when it is pressed. */
  spoken: string
}

const niceStep = (range: number): number => {
  const raw = range / 9
  const power = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw
}

/**
 * A figure a month, as a dash on a ladder of dashes. The best and the worst are
 * labelled; pressing any other says what it was.
 */
export function DashChart({
  points,
  format,
  better = 'high',
  about = false,
}: {
  points: readonly DashPoint[]
  format: (value: number) => string
  better?: 'high' | 'low'
  /** Estimates: written with a `~`, and none of them picked out as the best. */
  about?: boolean
}) {
  const height = 190
  const { color } = useTheme()
  const [picked, setPicked] = useState<string | null>(null)
  const [width, setWidth] = useState(300)
  const values = points.flatMap((p) => (p.value === null ? [] : [p.value]))
  if (!values.length) return null
  const high = Math.max(...values)
  const low = Math.min(...values)
  const step = niceStep(Math.max(high - low, high * 0.04, 0.1) * 1.3)
  const top = Math.ceil(high / step + 0.5) * step
  const bottom = Math.max(0, Math.floor(low / step - 0.5) * step)
  const rungs = Math.max(1, Math.round((top - bottom) / step))
  const LEFT = 34
  const HEAD = 18
  const slot = (width - LEFT) / points.length
  const dash = Math.min(22, slot * 0.72)
  const y = (value: number) => HEAD + (1 - (value - bottom) / (top - bottom)) * (height - HEAD)
  let ladder = ''
  for (let i = 0; i < points.length; i += 1) {
    const x = LEFT + slot * (i + 0.5) - dash / 2
    for (let r = 0; r <= rungs; r += 1) ladder += `M${x + 1} ${y(bottom + r * step)}h${dash - 2}`
  }
  const axis = [0, Math.floor(rungs / 2), rungs].map((r) => bottom + r * step)
  const highKey = points.findLast((p) => p.value === high)?.key
  const lowKey = points.findLast((p) => p.value === low)?.key
  const bestKey = about ? undefined : better === 'high' ? highKey : lowKey
  const labelled = new Set([highKey, lowKey, picked].filter(Boolean) as string[])
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <View style={{ height: height + 6 }}>
        <Svg width={width} height={height + 6} style={{ position: 'absolute' }}>
          <Path d={ladder} stroke={color['tick-off']} strokeWidth={2.6} strokeLinecap="round" />
          {points.map((p, i) =>
            p.value === null ? null : (
              <Line
                key={p.key}
                x1={LEFT + slot * (i + 0.5) - dash / 2 + 3}
                x2={LEFT + slot * (i + 0.5) + dash / 2 - 3}
                y1={y(p.value)}
                y2={y(p.value)}
                stroke={p.key === bestKey ? color.fuel : color.ink}
                strokeWidth={8}
                strokeLinecap="round"
              />
            ),
          )}
        </Svg>
        {axis.map((value) => (
          <View key={value} style={{ position: 'absolute', left: 0, top: y(value) - 8 }}>
            <Text variant="scale">{format(value)}</Text>
          </View>
        ))}
        {points.map((p, i) => (
          <Press
            key={p.key}
            feel="tick"
            disabled={p.value === null}
            onPress={() => setPicked(p.key)}
            accessibilityLabel={p.spoken}
            className="active:scale-100"
            style={{ position: 'absolute', left: LEFT + slot * i, width: slot, top: 0, bottom: 0 }}
          >
            {p.value !== null && labelled.has(p.key) ? (
              <View
                style={{
                  position: 'absolute',
                  left: -14,
                  right: -14,
                  top: p.key === lowKey && p.key !== highKey ? y(p.value) + 7 : y(p.value) - 23,
                }}
              >
                <Text variant="scale" center style={{ fontSize: 14 }}>
                  {`${about ? '~' : ''}${format(p.value)}`}
                </Text>
              </View>
            ) : null}
          </Press>
        ))}
      </View>
      <View className="flex-row" style={{ paddingLeft: LEFT }}>
        {points.map((p) => (
          <View key={p.key} style={{ width: slot }}>
            <Text variant="scale" center>
              {p.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
}

/**
 * The last few figures in one short line, each a dash over or under the average.
 * For a glance, beside the average in figures: `DashChart` is the one to read values from.
 */
export function DashLine({
  points,
  average,
}: {
  points: readonly { key: string; value: number; best?: boolean }[]
  average: number
}) {
  const height = 60
  const { color } = useTheme()
  const [width, setWidth] = useState(300)
  if (!points.length) return null
  // The average is always the middle, so over and under look the same distance away.
  const reach = Math.max(average * 0.08, ...points.map((p) => Math.abs(p.value - average)))
  const y = (value: number) => height / 2 - ((value - average) / reach) * (height / 2 - 5)
  const slot = width / points.length
  const dash = Math.min(22, slot * 0.72)
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={{ height }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      <Svg width={width} height={height}>
        <Line
          x1={1}
          x2={width - 1}
          y1={height / 2}
          y2={height / 2}
          stroke={color.ink4}
          strokeWidth={2}
          strokeDasharray="0.1 6"
          strokeLinecap="round"
        />
        {points.map((p, i) => (
          <Line
            key={p.key}
            x1={slot * (i + 0.5) - dash / 2 + 3}
            x2={slot * (i + 0.5) + dash / 2 - 3}
            y1={y(p.value)}
            y2={y(p.value)}
            stroke={p.best ? color.fuel : color.ink}
            strokeWidth={7}
            strokeLinecap="round"
          />
        ))}
      </Svg>
    </View>
  )
}

interface DayBar {
  key: string
  value: number
  role: Role | null
  spoken: string
}

/** A tick a day or a month, as tall as what was spent, in the colour of what most of it was. */
export function DayBars({
  days,
  labels,
  onPick,
  height = 150,
}: {
  days: readonly DayBar[]
  /** Under these positions, counted from 0. */
  labels: readonly { at: number; text: string }[]
  onPick?: (key: string) => void
  height?: number
}) {
  const { color } = useTheme()
  const [width, setWidth] = useState(300)
  const most = Math.max(1, ...days.map((d) => d.value))
  const slot = width / days.length
  // A square root keeps a RM2 parking day visible beside a RM300 service.
  const tall = (value: number) => Math.max(6, Math.sqrt(value / most) * (height - 6))
  return (
    <View
      // With nothing to press, the bars are read out as one, and not letter by letter.
      accessible={!onPick}
      accessibilityLabel={
        onPick
          ? undefined
          : days
              .filter((d) => d.value > 0)
              .map((d) => d.spoken)
              .join('; ')
      }
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      <View style={{ height }}>
        <Svg width={width} height={height} style={{ position: 'absolute' }}>
          {days.map((day, i) => {
            const x = slot * (i + 0.5)
            return day.value > 0 ? (
              <Line
                key={day.key}
                x1={x}
                x2={x}
                y1={height - 3}
                y2={height - tall(day.value) + 3}
                stroke={color[day.role ?? 'tick']}
                strokeWidth={5}
                strokeLinecap="round"
              />
            ) : (
              <Circle key={day.key} cx={x} cy={height - 2} r={1.6} fill={color['tick-off']} />
            )
          })}
        </Svg>
        {onPick
          ? days.map((day, i) => (
              <Press
                key={day.key}
                feel="tick"
                disabled={day.value === 0}
                accessibilityLabel={day.spoken}
                onPress={() => onPick(day.key)}
                hitSlop={0}
                className="active:scale-100"
                style={{ position: 'absolute', left: slot * i, width: slot, top: 0, bottom: 0 }}
              />
            ))
          : null}
      </View>
      <View style={{ height: 24 }}>
        {labels.map((label) => (
          <View
            key={label.at}
            style={{ position: 'absolute', top: 7, width: 40, left: slot * (label.at + 0.5) - 20 }}
          >
            <Text variant="scale" center>
              {label.text}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
}

/**
 * A price that holds for a week and then steps, so the line has steps in it.
 * Slide a finger along it to read any week.
 */
export function StepChart({
  values,
  role,
  format,
  dates,
  to,
  label,
}: {
  values: readonly number[]
  role: Role
  format: (value: number) => string
  /** When each value began. */
  dates: readonly string[]
  to: string
  /** What the line is of, for a screen reader. */
  label: string
}) {
  const height = 130
  const READOUT = 24
  const BUBBLE = 180
  const { color } = useTheme()
  const [width, setWidth] = useState(300)
  const [picked, setPicked] = useState<number | null>(null)
  // Two moves can arrive before the next render, and one week is one tick in the hand.
  const felt = useRef<number | null>(null)
  if (values.length < 2) return null
  const LEFT = 40
  const high = Math.max(...values)
  const low = Math.min(...values)
  const step = niceStep(Math.max(high - low, high * 0.03) * 2)
  const top = Math.ceil(high / step) * step
  const bottom = Math.floor(low / step) * step
  const span = Math.max(step, top - bottom)
  const y = (value: number) => 10 + (1 - (value - bottom) / span) * (height - 20)
  const slot = (width - LEFT - 10) / values.length
  let d = ''
  values.forEach((value, i) => {
    const x = LEFT + slot * i
    d += i === 0 ? `M${x} ${y(value)}` : `V${y(value)}`
    d += `H${x + slot}`
  })
  const lines = Array.from({ length: Math.round(span / step) + 1 }, (_, i) => bottom + i * step)
  // Nothing picked is the newest, which is the week everybody wants first.
  const at = Math.min(picked ?? values.length - 1, values.length - 1)
  const value = values[at] as number
  const dot = LEFT + slot * (picked === null ? values.length : at + 0.5)
  const pick = (index: number) => {
    const next = Math.max(0, Math.min(values.length - 1, index))
    if (next === felt.current) return
    felt.current = next
    haptic.tick()
    setPicked(next)
  }
  const weekAt = (x: number) => Math.floor((x - LEFT) / slot)
  // Sideways reads the chart. Up and down is still the page's.
  const slide = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-6, 6])
    .failOffsetY([-10, 10])
    .onStart((event) => pick(weekAt(event.x)))
    .onUpdate((event) => pick(weekAt(event.x)))
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((event) => pick(weekAt(event.x)))
  const left = Math.max(LEFT, Math.min(width - BUBBLE, dot - BUBBLE / 2))
  const said = `${format(value)}, ${dates[at]}`
  return (
    <GestureDetector gesture={Gesture.Exclusive(slide, tap)}>
      <View
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: said }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) =>
          pick(at + (event.nativeEvent.actionName === 'increment' ? 1 : -1))
        }
      >
        <View style={{ height: READOUT }}>
          <View
            style={{
              position: 'absolute',
              width: BUBBLE,
              left,
            }}
          >
            <Text
              variant="small"
              numberOfLines={1}
              maxFontSizeMultiplier={1.1}
              // Over the dot, or against the edge that the dot is near.
              style={{
                textAlign:
                  left < dot - BUBBLE / 2 ? 'right' : left > dot - BUBBLE / 2 ? 'left' : 'center',
              }}
            >
              {said}
            </Text>
          </View>
        </View>
        <View style={{ height }}>
          <Svg width={width} height={height} style={{ position: 'absolute' }}>
            {lines.map((line) => (
              <Line
                key={line}
                x1={LEFT}
                x2={width}
                y1={y(line)}
                y2={y(line)}
                stroke={color.line}
                strokeWidth={1}
              />
            ))}
            <Path
              d={d}
              fill="none"
              stroke={color[role]}
              strokeWidth={3.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {picked === null ? null : (
              <Line x1={dot} x2={dot} y1={0} y2={height} stroke={color.ink} strokeWidth={1.5} />
            )}
            <Circle cx={dot} cy={y(value)} r={5.5} fill={color[role]} />
          </Svg>
          {lines.map((line) => (
            <View key={line} style={{ position: 'absolute', left: 0, top: y(line) - 8 }}>
              <Text variant="scale">{format(line)}</Text>
            </View>
          ))}
        </View>
        <View className="flex-row justify-between pt-1.5" style={{ paddingLeft: LEFT }}>
          <Text variant="scale">{dates[0]}</Text>
          <Text variant="scale">{to}</Text>
        </View>
      </View>
    </GestureDetector>
  )
}

/** What comes next: each column is one more year without a claim. */
export function Stairs({
  steps,
  next,
}: {
  steps: readonly { label: string; value: number }[]
  /** The step being earned now. */
  next: number
}) {
  const { color } = useTheme()
  const most = Math.max(...steps.map((s) => s.value))
  return (
    <View className="flex-row items-end gap-3">
      {steps.map((step, i) => {
        const rungs = Math.max(3, Math.round((step.value / most) * 20))
        const stroke = i === next ? color.cover : i < next ? color.tick : color['tick-off']
        const height = rungs * 7.4
        return (
          <View key={step.label} className="flex-1" accessible accessibilityLabel={step.label}>
            <Svg width="100%" height={height}>
              {Array.from({ length: rungs }, (_, r) => (
                <Line
                  // biome-ignore lint/suspicious/noArrayIndexKey: a rung is its position
                  key={r}
                  x1="3%"
                  x2="97%"
                  y1={r * 7.4 + 3}
                  y2={r * 7.4 + 3}
                  stroke={stroke}
                  strokeWidth={3.2}
                  strokeLinecap="round"
                />
              ))}
            </Svg>
            <View className="pt-2">
              <Text variant="scale" center tone={i === next ? 'ink' : 'ink2'}>
                {step.label}
              </Text>
            </View>
          </View>
        )
      })}
    </View>
  )
}
