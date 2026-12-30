import { useIsFocused } from 'expo-router'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  BackHandler,
  Modal,
  type ModalProps,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native'
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler'
import { KeyboardAvoidingView } from 'react-native-keyboard-controller'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { useTheme } from '@/theme'
import { MAX_WIDTH } from './Screen'
import { Text } from './Text'

const OPEN = { duration: 260, easing: Easing.out(Easing.cubic) }
const SHUT = { duration: 200, easing: Easing.in(Easing.cubic) }

/** Takes what `Modal` takes, and only draws what is in it. Android's back still closes it. */
function InPlace({ children, onRequestClose }: ModalProps) {
  // Called without the event `Modal` would have given it, which nothing here reads.
  const close = useRef<(() => void) | undefined>(undefined)
  close.current = onRequestClose as (() => void) | undefined
  // Not while a notification has opened another screen over it.
  const focused = useIsFocused()
  useEffect(() => {
    if (!focused) return
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      close.current?.()
      return true
    })
    return () => back.remove()
  }, [focused])
  return children
}

/**
 * A panel that comes up over the screen to choose something, and goes away when
 * pulled down, tapped outside, or backed out of.
 *
 * It stays mounted until it has slid away, so `open` can simply be a boolean.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  inPlace,
}: {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
  footer?: ReactNode
  /**
   * For a sheet that is a route of its own, already drawn over the screen behind. A second
   * native modal would wait for the route to finish arriving before it showed anything.
   */
  inPlace?: boolean
}) {
  const { t } = useTranslation()
  const { color } = useTheme()
  const insets = useSafeAreaInsets()
  const window = useWindowDimensions()
  const [mounted, setMounted] = useState(open)
  const y = useSharedValue(window.height)

  const unmount = useCallback(() => setMounted(false), [])
  useEffect(() => {
    if (open) {
      setMounted(true)
      y.value = withTiming(0, OPEN)
    } else {
      y.value = withTiming(window.height, SHUT, (finished) => {
        if (finished) scheduleOnRN(unmount)
      })
    }
  }, [open, y, window.height, unmount])

  const pull = Gesture.Pan()
    .onUpdate((event) => {
      y.value = Math.max(0, event.translationY)
    })
    .onEnd((event) => {
      if (event.translationY > 110 || event.velocityY > 900) scheduleOnRN(onClose)
      else y.value = withTiming(0, OPEN)
    })

  const panel = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }))
  const scrim = useAnimatedStyle(() => ({
    opacity: Math.max(0, Math.min(1, 1 - y.value / (window.height * 0.6))),
  }))
  if (!mounted) return null
  const Over = inPlace ? InPlace : Modal
  return (
    <Over
      transparent
      visible
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View
          style={[
            { position: 'absolute', inset: 0, backgroundColor: 'rgba(13,15,18,0.45)' },
            scrim,
          ]}
        >
          <Pressable
            style={{ flex: 1 }}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('close')}
          />
        </Animated.View>
        <KeyboardAvoidingView
          behavior="padding"
          pointerEvents="box-none"
          style={{ flex: 1, justifyContent: 'flex-end', paddingTop: insets.top + 24 }}
        >
          <Animated.View
            accessibilityViewIsModal
            style={[
              {
                width: '100%',
                maxWidth: MAX_WIDTH,
                alignSelf: 'center',
                // Shorter when the keyboard is up, so the title and the field stay in view.
                flexShrink: 1,
                backgroundColor: color.canvas,
                borderTopLeftRadius: 36,
                borderTopRightRadius: 36,
              },
              panel,
            ]}
          >
            <GestureDetector gesture={pull}>
              <View className="px-gutter pb-2">
                <View className="mt-2 mb-3 h-[5px] w-[38px] self-center rounded-full bg-ink4 opacity-70" />
                {title ? (
                  <Text variant="fact" accessibilityRole="header">
                    {title}
                  </Text>
                ) : null}
              </View>
            </GestureDetector>
            <ScrollView
              style={{ flexGrow: 0 }}
              contentContainerStyle={{
                paddingHorizontal: 20,
                paddingTop: 6,
                paddingBottom: footer ? 12 : insets.bottom + 20,
                gap: 12,
              }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              {children}
            </ScrollView>
            {footer ? (
              <View
                className="gap-2.5 px-gutter pt-1"
                style={{ paddingBottom: insets.bottom + 12 }}
              >
                {footer}
              </View>
            ) : null}
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Over>
  )
}
