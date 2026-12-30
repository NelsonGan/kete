import { useRef, useState } from 'react'
import { View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { haptic } from '@/lib/haptics'
import { useTheme } from '@/theme'
import { Text } from './Text'
import { Ticks } from './ticks'

const PARTS = 8
/** Ticks to an eighth. */
const EACH = 5
const MARKS = [
  { at: 0, text: 'E' },
  { at: 2, text: '¼' },
  { at: 4, text: '½' },
  { at: 6, text: '¾' },
  { at: 8, text: 'F' },
]

/**
 * A fuel gauge to point at, in eighths, which is as well as one is read. Nothing is lit
 * until the driver says, and pressing the same mark again takes it back.
 */
export function TankGauge({
  value,
  least,
  onChange,
  label,
}: {
  /** Eighths, 1 to 7. Null when it was not said. */
  value: number | null
  /** What was just pumped is in there, so it cannot be less than this. */
  least: number
  onChange: (eighths: number | null) => void
  label: string
}) {
  const { color } = useTheme()
  const [width, setWidth] = useState(300)
  const now = useRef(value)
  now.current = value
  const keep = (eighths: number) => Math.max(least, Math.min(PARTS - 1, eighths))
  const set = (next: number) => {
    if (next === now.current) return
    haptic.tick()
    now.current = next
    onChange(next)
  }
  const clear = () => {
    haptic.tick()
    now.current = null
    onChange(null)
  }
  const at = (x: number) => Math.round((x / width) * PARTS)
  const pan = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-3, 3])
    .failOffsetY([-14, 14])
    .onUpdate((event) => set(keep(at(event.x))))
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((event) => {
      const mark = at(event.x)
      // Only the lit mark itself. Lower than there can be is not asking to clear it.
      if (mark !== now.current) return set(keep(mark))
      clear()
    })
  return (
    <GestureDetector gesture={Gesture.Race(pan, tap)}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: value === null ? '–' : `${value}/${PARTS}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => {
          const up = event.nativeEvent.actionName === 'increment'
          if (value === null) {
            if (up) set(keep(PARTS / 2))
          } else if (!up && value <= least) clear()
          else set(keep(value + (up ? 1 : -1)))
        }}
        className="py-2"
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        <Ticks
          total={PARTS * EACH + 1}
          height={34}
          stroke={3.4}
          runs={value === null ? [] : [{ count: value * EACH + 1, color: color.fuel }]}
        />
        <View style={{ height: 22 }}>
          {MARKS.map((mark) => (
            <View
              key={mark.at}
              style={{
                position: 'absolute',
                top: 4,
                width: 30,
                left: Math.max(0, Math.min(width - 30, (mark.at / PARTS) * width - 15)),
              }}
            >
              <Text
                variant="scale"
                maxFontSizeMultiplier={1.15}
                style={{
                  textAlign: mark.at === 0 ? 'left' : mark.at === PARTS ? 'right' : 'center',
                }}
              >
                {mark.text}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </GestureDetector>
  )
}
