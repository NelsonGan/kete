import type { Face as FaceName } from '@kete/shared'
import { useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, View } from 'react-native'
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '@/theme'
import { RoundButton } from './Button'
import { cn } from './cn'
import { FacePanel } from './face'
import type { IconName } from './Icon'
import { Text } from './Text'

/** Wide enough for a phone and no wider, so an iPad shows a phone's layout centred. */
export const MAX_WIDTH = 560

export const Column = ({ children, className }: { children: ReactNode; className?: string }) => (
  <View className={cn('w-full self-center', className)} style={{ maxWidth: MAX_WIDTH }}>
    {children}
  </View>
)

/** Goes back, or home when the screen was opened by a link and nothing is behind it. */
export function useLeave(): () => void {
  const router = useRouter()
  return () => (router.canGoBack() ? router.back() : router.replace('/'))
}

export interface TopAction {
  icon: IconName
  label: string
  onPress: () => void
  dot?: boolean
}

/** Back or close on the left, what this is in the middle, one more thing on the right. */
export function TopBar({
  title,
  center,
  close,
  onBack,
  action,
  start,
}: {
  title?: string
  /** Something in place of the title, such as a plate or how far through a setup is. */
  center?: ReactNode
  /** An X instead of an arrow, for something being made rather than visited. */
  close?: boolean
  onBack?: (() => void) | null
  action?: TopAction | null
  start?: ReactNode
}) {
  const leave = useLeave()
  const { t } = useTranslation()
  return (
    <View className="h-12 flex-row items-center justify-between">
      <View className="min-w-[44px] items-start">
        {start ??
          (onBack === null ? null : (
            <RoundButton
              icon={close ? 'x-bold' : 'arrow-left-bold'}
              label={close ? t('close') : t('back')}
              onPress={onBack ?? leave}
            />
          ))}
      </View>
      <View className="min-w-0 flex-1 items-center px-2">
        {center ?? (
          <Text variant="label" numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
        )}
      </View>
      <View className="min-w-[44px] items-end">
        {action ? (
          <RoundButton
            icon={action.icon}
            label={action.label}
            onPress={action.onPress}
            dot={action.dot}
          />
        ) : null}
      </View>
    </View>
  )
}

/**
 * The one way a screen is laid out: a bar, what scrolls, and the main action held
 * at the bottom where a thumb is.
 *
 * With `face`, the top of the screen is a panel in that colour holding `hero`,
 * and the bar and the status bar sit on it.
 */
export function Screen({
  bar,
  face,
  hero,
  children,
  footer,
  scroll = true,
  tabs,
  className,
  keyboard,
}: {
  bar?: ReactNode
  face?: FaceName
  hero?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  scroll?: boolean
  /** Inside the tab bar: leaves room for it under the last thing. */
  tabs?: boolean
  className?: string
  /** Has text fields, so the field being typed in is kept above the keyboard. */
  keyboard?: boolean
}) {
  const insets = useSafeAreaInsets()
  const { scheme, face: paletteOf } = useTheme()
  const palette = face ? paletteOf(face) : null
  const dark = palette ? !palette.bright : scheme === 'dark'
  const bottom = tabs ? 118 + insets.bottom : footer ? 20 : 28 + insets.bottom

  const top = (
    <Column className="px-[18px]">
      <View style={{ height: insets.top + 4 }} />
      {bar}
    </Column>
  )
  const body = (
    <>
      {face && palette ? (
        <FacePanel face={palette} className="overflow-hidden rounded-b-panel">
          {top}
          <Column>{hero}</Column>
        </FacePanel>
      ) : null}
      {children ? (
        <Column className={cn('gap-3 px-gutter', face ? 'pt-4' : 'pt-3', className)}>
          {children}
        </Column>
      ) : null}
    </>
  )
  const Scroller = keyboard ? KeyboardAwareScrollView : ScrollView
  return (
    <View className="flex-1 bg-canvas">
      <StatusBar style={dark ? 'light' : 'dark'} />
      {face ? null : top}
      {scroll ? (
        <Scroller
          className="flex-1"
          contentContainerStyle={{ paddingBottom: bottom }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
          // A panel's colour must reach the top when pulled, not show the canvas.
          bounces={!face}
          overScrollMode={face ? 'never' : 'auto'}
          {...(keyboard ? { bottomOffset: 96 } : {})}
        >
          {body}
        </Scroller>
      ) : (
        <View className="flex-1">{body}</View>
      )}
      {footer ? <Footer>{footer}</Footer> : null}
    </View>
  )
}

/** Holds the main action, above the home indicator and above the keyboard. */
export function Footer({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets()
  const pad = Math.max(16, insets.bottom + 4)
  return (
    <KeyboardStickyView offset={{ closed: 0, opened: insets.bottom - 6 }}>
      <View className="bg-canvas pt-2.5" style={{ paddingBottom: pad }}>
        <Column className="gap-2.5 px-gutter">{children}</Column>
      </View>
    </KeyboardStickyView>
  )
}

/** A screen's own name, large, for the tabs. */
export function BigTitle({ children, end }: { children: string; end?: ReactNode }) {
  return (
    <View className="h-14 flex-row items-center justify-between">
      <Text variant="title" accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1 }}>
        {children}
      </Text>
      <View className="flex-row gap-2">{end}</View>
    </View>
  )
}
