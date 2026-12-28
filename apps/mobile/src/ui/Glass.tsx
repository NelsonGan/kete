import { GlassContainer, GlassView, isGlassEffectAPIAvailable } from 'expo-glass-effect'
import type { ReactNode } from 'react'
import { View, type ViewStyle } from 'react-native'
import { useTheme } from '@/theme'

/** Apple's own Liquid Glass, on the phones that have it. */
export const hasGlass = isGlassEffectAPIAvailable()

const lift: ViewStyle = {
  shadowColor: '#15181D',
  shadowOpacity: 0.18,
  shadowRadius: 22,
  shadowOffset: { width: 0, height: 9 },
  elevation: 10,
}

/**
 * Something that floats over the screen. Glass where the system draws it, which
 * bends and picks up whatever passes behind. Anywhere else, a solid soft panel.
 */
export function Glass({
  children,
  style,
  tint,
  solid,
}: {
  children: ReactNode
  style?: ViewStyle
  tint?: string
  /** What it is made of without glass. */
  solid?: string
}) {
  const { color, scheme } = useTheme()
  if (!hasGlass) {
    return (
      <View style={[{ backgroundColor: solid ?? tint ?? color.card }, lift, style]}>
        {children}
      </View>
    )
  }
  return (
    <GlassView
      isInteractive
      glassEffectStyle="regular"
      colorScheme={scheme}
      tintColor={tint}
      style={style}
    >
      {children}
    </GlassView>
  )
}

/** Pieces of glass close enough to flow into each other. */
export function GlassGroup({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return hasGlass ? (
    <GlassContainer spacing={12} style={style}>
      {children}
    </GlassContainer>
  ) : (
    <View style={style}>{children}</View>
  )
}
