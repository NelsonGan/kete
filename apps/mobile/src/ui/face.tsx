import type { Face as FaceName } from '@kete/shared'
import { createContext, type ReactNode, use, useMemo } from 'react'
import { View, type ViewStyle } from 'react-native'
import { type FacePalette, useTheme } from '@/theme'

/**
 * Whatever sits on a coloured panel takes that panel's ink without being told.
 * Null everywhere else.
 */
const FaceContext = createContext<FacePalette | null>(null)
export const useFace = () => use(FaceContext)

/** A panel in a vehicle's own colour. By night it goes dark and the ticks keep the colour. */
export function FacePanel({
  face,
  children,
  className,
  style,
}: {
  face: FaceName | FacePalette
  children?: ReactNode
  className?: string
  style?: ViewStyle
}) {
  const { face: paletteOf } = useTheme()
  const palette = useMemo(
    () => (typeof face === 'string' ? paletteOf(face) : face),
    [face, paletteOf],
  )
  return (
    <FaceContext value={palette}>
      <View className={className} style={[{ backgroundColor: palette.panel }, style]}>
        {children}
      </View>
    </FaceContext>
  )
}

/** Takes something out of the panel's influence, such as a white card lying on it. */
export function OffFace({ children }: { children: ReactNode }) {
  return <FaceContext value={null}>{children}</FaceContext>
}
