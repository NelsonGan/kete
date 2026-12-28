import { useEffect, useState } from 'react'
import { View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { INK, useTheme, YELLOW } from '@/theme'
import { Glass, GlassGroup } from './Glass'
import { Icon, type IconName } from './Icon'
import { Press } from './Press'
import { MAX_WIDTH } from './Screen'
import { Text } from './Text'

export interface Tab {
  key: string
  title: string
  icon: IconName
  /** Filled when it is the one showing, like a light coming on. */
  iconOn: IconName
}

const HEIGHT = 64
const PAD = 4
const SLIDE = { damping: 26, stiffness: 320, mass: 0.8 }

/**
 * Four places and one button, floating on glass. The mark behind the open tab
 * slides to the next one. The button is the one thing people open Kete for.
 */
export function TabBar({
  tabs,
  current,
  onTab,
  onAdd,
  addLabel,
}: {
  tabs: readonly Tab[]
  current: string
  onTab: (key: string) => void
  onAdd: () => void
  addLabel: string
}) {
  const { color, scheme } = useTheme()
  const insets = useSafeAreaInsets()
  const still = useReducedMotion()
  const [width, setWidth] = useState(0)
  const slot = width ? (width - PAD * 2) / tabs.length : 0
  const at = Math.max(
    0,
    tabs.findIndex((tab) => tab.key === current),
  )
  const x = useSharedValue(at)
  useEffect(() => {
    x.value = still ? at : withSpring(at, SLIDE)
  }, [at, still, x])
  const mark = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * slot }] }))
  return (
    <View
      pointerEvents="box-none"
      className="absolute right-0 left-0 items-center px-5"
      style={{ bottom: Math.max(14, insets.bottom - 10) }}
    >
      <GlassGroup
        style={{
          width: '100%',
          maxWidth: MAX_WIDTH,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <Glass style={{ flex: 1, height: HEIGHT, borderRadius: HEIGHT / 2 }}>
          <View
            accessibilityRole="tablist"
            className="flex-1 flex-row"
            style={{ padding: PAD }}
            onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          >
            {slot ? (
              <Animated.View
                style={[
                  {
                    position: 'absolute',
                    left: PAD,
                    top: PAD,
                    width: slot,
                    height: HEIGHT - PAD * 2,
                    borderRadius: HEIGHT / 2,
                    backgroundColor:
                      scheme === 'dark' ? 'rgba(255,255,255,0.14)' : 'rgba(21,24,29,0.09)',
                  },
                  mark,
                ]}
              />
            ) : null}
            {tabs.map((tab) => {
              const on = tab.key === current
              const ink = on ? color.ink : color.ink2
              return (
                <Press
                  key={tab.key}
                  feel="tick"
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={tab.title}
                  onPress={() => onTab(tab.key)}
                  className="flex-1 items-center justify-center gap-[3px]"
                >
                  <Icon name={on ? tab.iconOn : tab.icon} size={24} color={ink} />
                  <Text variant="tab" color={ink} numberOfLines={1}>
                    {tab.title}
                  </Text>
                </Press>
              )
            })}
          </View>
        </Glass>
        <Glass tint={YELLOW} style={{ width: HEIGHT, height: HEIGHT, borderRadius: HEIGHT / 2 }}>
          <Press
            onPress={onAdd}
            accessibilityLabel={addLabel}
            className="flex-1 items-center justify-center"
          >
            <Icon name="plus-bold" size={27} color={INK} />
          </Press>
        </Glass>
      </GlassGroup>
    </View>
  )
}
