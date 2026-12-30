import { type ReactNode, useCallback, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  cancelAnimation,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { haptic } from '@/lib/haptics'
import { useTheme } from '@/theme'
import { Icon } from './Icon'
import { Press } from './Press'

const HEIGHT = 72
const SETTLE = { duration: 180 }

interface Item {
  id: string
  /** Said by a screen reader, which moves the row with actions instead of a drag. */
  label: string
  body: ReactNode
  selected?: boolean
  onPress: () => void
}

/** Rows to choose from, put in another order by the handle at their end. All are one height. */
export function Reorder({
  items,
  onOrder,
}: {
  items: readonly Item[]
  onOrder: (ids: string[]) => void
}) {
  const ids = items.map((item) => item.id)
  const order = useSharedValue(ids)
  const held = useSharedValue<string | null>(null)
  const saved = ids.join()
  // What is saved wins, except under a finger: `drop` settles that. A row that another phone
  // took away while it was held never lets go by itself.
  useEffect(() => {
    const now = saved ? saved.split(',') : []
    if (held.value !== null && now.includes(held.value)) return
    held.value = null
    order.value = now
  }, [saved, order, held])
  const move = (id: string, by: 1 | -1) => {
    const to = ids.indexOf(id) + by
    if (to < 0 || to >= ids.length) return
    const next = ids.filter((other) => other !== id)
    next.splice(to, 0, id)
    onOrder(next)
  }
  // A row taken away while it was held still lets go, after its last render. Reading the list
  // as it is now keeps it from putting itself back.
  const latest = useRef({ ids, onOrder })
  latest.current = { ids, onOrder }
  /** Null when the drag was taken away, by a call or a second finger, and not let go of. */
  const drop = useCallback(
    (dropped: string[] | null) => {
      const { ids, onOrder } = latest.current
      const kept = (dropped ?? ids).filter((id) => ids.includes(id))
      const next = [...kept, ...ids.filter((id) => !kept.includes(id))]
      // Another row may have been picked up already.
      if (held.value === null) order.value = next
      if (next.join() !== ids.join()) onOrder(next)
    },
    [held, order],
  )
  return (
    <View style={{ height: items.length * HEIGHT }}>
      {items.map((item, at) => (
        <Line
          key={item.id}
          item={item}
          at={at}
          last={at === items.length - 1}
          order={order}
          held={held}
          onMove={(by) => move(item.id, by)}
          onDrop={drop}
        />
      ))}
    </View>
  )
}

function Line({
  item: { id, label, body, selected, onPress },
  at,
  last,
  order,
  held,
  onMove,
  onDrop,
}: {
  item: Item
  at: number
  last: boolean
  order: SharedValue<string[]>
  held: SharedValue<string | null>
  onMove: (by: 1 | -1) => void
  onDrop: (ids: string[] | null) => void
}) {
  const { t } = useTranslation()
  const { color } = useTheme()
  const y = useSharedValue(at * HEIGHT)
  const from = useSharedValue(0)
  const tick = haptic.tick

  useAnimatedReaction(
    () => order.value.indexOf(id),
    (now, before) => {
      if (now < 0 || now === before || held.value === id) return
      y.value = before === null ? now * HEIGHT : withTiming(now * HEIGHT, SETTLE)
    },
  )

  const drag = Gesture.Pan()
    // Takes hold at once, before the sheet can scroll.
    .minDistance(0)
    .maxPointers(1)
    .onStart(() => {
      if (held.value !== null) return
      held.value = id
      cancelAnimation(y)
      from.value = y.value
    })
    .onUpdate((event) => {
      if (held.value !== id) return
      const lowest = (order.value.length - 1) * HEIGHT
      y.value = Math.max(0, Math.min(lowest, from.value + event.translationY))
      const to = Math.round(y.value / HEIGHT)
      if (to === order.value.indexOf(id)) return
      const next = order.value.filter((other) => other !== id)
      next.splice(to, 0, id)
      order.value = next
      scheduleOnRN(tick)
    })
    .onFinalize((_event, finished) => {
      if (held.value !== id) return
      held.value = null
      const slot = order.value.indexOf(id)
      if (slot >= 0) y.value = withTiming(slot * HEIGHT, SETTLE)
      scheduleOnRN(onDrop, finished ? order.value : null)
    })

  const place = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }],
    zIndex: held.value === id ? 1 : 0,
    backgroundColor: held.value === id ? color.inset : color.card,
  }))
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: 0,
          right: 0,
          height: HEIGHT,
          borderRadius: 18,
          flexDirection: 'row',
          alignItems: 'center',
        },
        place,
      ]}
    >
      <Press
        onPress={onPress}
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        accessibilityActions={[
          ...(at > 0 ? [{ name: 'up', label: t('vehicle.moveUp') }] : []),
          ...(last ? [] : [{ name: 'down', label: t('vehicle.moveDown') }]),
        ]}
        onAccessibilityAction={({ nativeEvent: { actionName } }) => {
          if (actionName === 'up') onMove(-1)
          else if (actionName === 'down') onMove(1)
        }}
        className="h-full min-w-0 flex-1 flex-row items-center gap-3"
      >
        {body}
      </Press>
      <GestureDetector gesture={drag}>
        <View
          className="-mr-2 h-full w-12 items-center justify-center"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Icon name="dots-six-vertical-bold" size={26} tone="ink3" />
        </View>
      </GestureDetector>
    </Animated.View>
  )
}
