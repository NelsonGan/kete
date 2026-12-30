import type { WidgetKind } from '@kete/shared'
import { getWidgetsModule } from '@modules/kete-widgets'
import { Image } from 'expo-image'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { reportError } from '@/lib/errors'
import { useTheme } from '@/theme'
import type { useWidgetDocument } from './useWidgets'

export type WidgetSize = 'small' | 'medium' | 'large'
/** In points, on the phone most of them are designed on. */
const FRAME: Record<WidgetSize, { width: number; height: number }> = {
  small: { width: 170, height: 170 },
  medium: { width: 364, height: 170 },
  large: { width: 364, height: 382 },
}
/** Quick logging has four buttons, and nowhere to put them on a small one. */
export const widgetSizes = (kind: WidgetKind): WidgetSize[] =>
  kind === 'log'
    ? ['medium']
    : kind === 'month' || kind === 'car'
      ? ['small', 'medium', 'large']
      : ['small', 'medium']

/** The widget as it will be, drawn by its own code. The last one stays until the next is ready. */
export function WidgetPreview({
  kind,
  size,
  width,
  made,
}: {
  kind: WidgetKind
  size: WidgetSize
  width: number
  made: ReturnType<ReturnType<typeof useWidgetDocument>>
}) {
  const { scheme } = useTheme()
  const [drawn, setDrawn] = useState<{ size: WidgetSize; uri: string | null } | null>(null)
  const frame = FRAME[size]
  useEffect(() => {
    let live = true
    getWidgetsModule()
      ?.preview(made.document, made.files, { kind, size, ...frame, dark: scheme === 'dark' })
      .then((uri) => live && setDrawn({ size, uri }))
      .catch((error) => reportError(error, { where: 'widget preview', kind }))
    return () => {
      live = false
    }
  }, [made, kind, size, frame, scheme])
  // Another size is another shape, and would be shown pulled out of its own.
  const uri = drawn?.size === size ? drawn.uri : null
  const height = (width * frame.height) / frame.width
  // As round as the home screen makes it, at this scale.
  const radius = (26 * width) / frame.width
  return (
    <View
      className="overflow-hidden bg-card"
      style={{ width, height, borderRadius: radius, borderCurve: 'continuous' }}
    >
      {uri ? (
        <Image
          source={{ uri }}
          style={{ width, height }}
          contentFit="fill"
          transition={0}
          accessible={false}
        />
      ) : null}
    </View>
  )
}
