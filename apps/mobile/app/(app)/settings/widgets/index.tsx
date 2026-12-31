import { lockedWidgets, WIDGETS, type WidgetKind } from '@kete/shared'
import { useIsFocused, useRouter } from 'expo-router'
import { useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useWindowDimensions, View } from 'react-native'
import { useHasPro } from '@/data'
import { WidgetPreview, widgetSizes } from '@/features/widgets/Preview'
import { useWidgetDocument } from '@/features/widgets/useWidgets'
import { Icon, MAX_WIDTH, Press, Screen, Text, TopBar } from '@/ui'

const GAP = 14

/** Every widget as it would look with this driver's own vehicle. Each opens its own page. */
export default function Widgets() {
  const { t } = useTranslation()
  const window = useWindowDimensions()
  const locked = lockedWidgets(useHasPro())
  const make = useWidgetDocument()
  const focused = useIsFocused()
  // Under a widget's own page nothing here can be seen, so nothing is drawn until it is.
  const fresh = useMemo(() => (focused ? make(true) : null), [make, focused])
  const last = useRef(fresh)
  // Coming back with nothing changed must not draw all of them again.
  if (fresh && fresh.document !== last.current?.document) last.current = fresh
  const made = last.current
  const column = Math.min(window.width, MAX_WIDTH) - 40
  return (
    <Screen bar={<TopBar title={t('widgets.title')} />}>
      <View className="flex-row flex-wrap" style={{ columnGap: GAP, rowGap: 20 }}>
        {WIDGETS.map((kind) => {
          const size = widgetSizes(kind)[0] ?? 'small'
          const width = size === 'small' ? (column - GAP) / 2 : column
          return (
            <Item key={kind} kind={kind} width={width} locked={locked.includes(kind)}>
              {made ? <WidgetPreview kind={kind} size={size} width={width} made={made} /> : null}
            </Item>
          )
        })}
      </View>
    </Screen>
  )
}

function Item({
  kind,
  width,
  locked,
  children,
}: {
  kind: WidgetKind
  width: number
  locked: boolean
  children: React.ReactNode
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const name = t(`widgets.names.${kind}`)
  return (
    <Press
      onPress={() => router.push({ pathname: '/settings/widgets/[kind]', params: { kind } })}
      accessibilityLabel={locked ? `${name}, Pro` : name}
      style={{ width }}
      className="gap-2"
    >
      {children}
      <View className="flex-row items-center justify-center gap-1.5">
        <Text variant="small" numberOfLines={1} style={{ flexShrink: 1 }}>
          {name}
        </Text>
        {locked ? <Icon name="lock-simple-fill" size={14} tone="ink3" /> : null}
      </View>
    </Press>
  )
}
