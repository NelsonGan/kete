import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { haptic } from '@/lib/haptics'
import { useTheme } from '@/theme'
import { Text } from './Text'
import { Ticks } from './ticks'

const HANDLE = 22
const TICKS = 50

/** Two handles on a row of ticks: where something started and where it stopped, 0 to 100. */
export function BatteryRange({
  from,
  to,
  onChange: change,
}: {
  from: number
  to: number
  onChange: (range: { from: number; to: number }) => void
}) {
  const { t } = useTranslation()
  const onChange = (from: number, to: number) => change({ from, to })
  const { color } = useTheme()
  const [width, setWidth] = useState(300)
  const holding = useRef<'from' | 'to'>('to')
  const now = useRef({ from, to })
  now.current = { from, to }

  const move = (x: number) => {
    const at = Math.max(0, Math.min(100, Math.round((x / width) * 100)))
    const { from: a, to: b } = now.current
    const next = holding.current === 'from' ? [Math.min(at, b - 1), b] : [a, Math.max(at, a + 1)]
    if (next[0] === a && next[1] === b) return
    if (at % 10 === 0) haptic.firm()
    else haptic.tick()
    onChange(Math.max(0, next[0] as number), Math.min(100, next[1] as number))
  }
  const pan = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-3, 3])
    .failOffsetY([-14, 14])
    .onBegin((event) => {
      const at = (event.x / width) * 100
      const { from: a, to: b } = now.current
      holding.current = Math.abs(at - a) < Math.abs(at - b) ? 'from' : 'to'
    })
    .onUpdate((event) => move(event.x))
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((event) => {
      const at = (event.x / width) * 100
      holding.current =
        Math.abs(at - now.current.from) < Math.abs(at - now.current.to) ? 'from' : 'to'
      move(event.x)
    })

  // Two numbers side by side need room. Closer than that, they are said as one.
  const close = ((to - from) / 100) * width < 46
  const marks = close
    ? [{ at: (from + to) / 2, text: `${from}% – ${to}%`, wide: 110 }]
    : [from, to].map((at) => ({ at, text: `${at}%`, wide: 60 }))
  const tick = (percent: number) => Math.round((percent / 100) * TICKS)
  const handle = (percent: number, label: string, side: 'from' | 'to') => (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: percent, text: `${percent}%` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => {
        const by = event.nativeEvent.actionName === 'increment' ? 5 : -5
        if (side === 'from') onChange(Math.max(0, Math.min(to - 1, from + by)), to)
        else onChange(from, Math.min(100, Math.max(from + 1, to + by)))
      }}
      style={{
        position: 'absolute',
        left: (percent / 100) * width - HANDLE / 2,
        top: -8,
        width: HANDLE,
        height: 52,
        borderRadius: HANDLE / 2,
        backgroundColor: color.raised,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#15181D',
        shadowOpacity: 0.22,
        shadowRadius: 7,
        shadowOffset: { width: 0, height: 2 },
        elevation: 4,
      }}
    >
      <View style={{ width: 3, height: 18, borderRadius: 2, backgroundColor: color.ink4 }} />
    </View>
  )
  return (
    <View>
      <GestureDetector gesture={Gesture.Race(pan, tap)}>
        <View className="py-2" onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
          <Ticks
            total={TICKS}
            height={36}
            stroke={3.4}
            runs={[
              { count: tick(from), color: color['tick-off'] },
              { count: Math.max(1, tick(to) - tick(from)), color: color.fuel },
            ]}
          />
          <View style={{ position: 'absolute', left: 0, right: 0, top: 8 }}>
            {handle(from, t('log.batteryFrom'), 'from')}
            {handle(to, t('log.batteryTo'), 'to')}
          </View>
        </View>
      </GestureDetector>
      <View style={{ height: 26 }}>
        {marks.map(({ at, text, wide }, i) => (
          <View
            // biome-ignore lint/suspicious/noArrayIndexKey: the two ends of one range
            key={i}
            style={{
              position: 'absolute',
              top: 5,
              width: wide,
              left: Math.max(-12, Math.min(width + 12 - wide, (at / 100) * width - wide / 2)),
            }}
          >
            <Text variant="small" center>
              {text}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
}
