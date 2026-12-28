import { createContext, type ReactNode, use, useCallback, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, View } from 'react-native'
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '@/theme'
import { Icon, type IconName } from './Icon'
import { Press } from './Press'
import { Text } from './Text'

export interface Toast {
  title: string
  icon?: IconName
  action?: { title: string; onPress: () => void }
}

const ToastContext = createContext<(toast: Toast) => void>(() => undefined)
/** Says something happened, for a few seconds, with one thing to do about it. */
export const useToast = () => use(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(Toast & { key: number }) | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const insets = useSafeAreaInsets()
  const { color, scheme } = useTheme()

  const hide = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    setToast(null)
  }, [])
  const show = useCallback((next: Toast) => {
    if (timer.current) clearTimeout(timer.current)
    setToast({ ...next, key: Date.now() })
    AccessibilityInfo.announceForAccessibility(next.title)
    // Long enough to reach for Undo.
    timer.current = setTimeout(() => setToast(null), next.action ? 6_000 : 3_200)
  }, [])
  const value = useMemo(() => show, [show])

  return (
    <ToastContext value={value}>
      {children}
      {toast ? (
        <Animated.View
          key={toast.key}
          entering={FadeInDown.duration(180)}
          exiting={FadeOutDown.duration(140)}
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            left: 16,
            right: 16,
            bottom: insets.bottom + 100,
            alignItems: 'center',
          }}
        >
          <View
            className="min-h-[52px] max-w-full flex-row items-center gap-2.5 rounded-[26px] py-2 pl-4"
            style={{
              paddingRight: toast.action ? 8 : 18,
              backgroundColor: color.cta,
              shadowColor: '#000',
              shadowOpacity: 0.25,
              shadowRadius: 18,
              shadowOffset: { width: 0, height: 8 },
              elevation: 8,
            }}
          >
            <Icon name={toast.icon ?? 'check-circle-fill'} size={21} color={color['on-cta']} />
            <Text variant="small" color={color['on-cta']} style={{ flexShrink: 1 }}>
              {toast.title}
            </Text>
            {toast.action ? (
              <Press
                onPress={() => {
                  toast.action?.onPress()
                  hide()
                }}
                className="h-9 justify-center rounded-full px-3.5"
                style={{
                  backgroundColor:
                    scheme === 'dark' ? 'rgba(21,24,29,0.12)' : 'rgba(255,255,255,0.16)',
                }}
              >
                <Text variant="small" color={color['on-cta']}>
                  {toast.action.title}
                </Text>
              </Press>
            ) : null}
          </View>
        </Animated.View>
      ) : null}
    </ToastContext>
  )
}
