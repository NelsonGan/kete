import { Fragment } from 'react'
import { Text as NativeText, View } from 'react-native'
import { groupTile } from '@/theme'
import { Icon, type IconName } from './Icon'
import { Text, type TextVariant, useToneColor } from './Text'

/** The tiles that can sit in a sentence, and whose colour each takes. */
const TILES: Record<string, keyof typeof groupTile> = {
  'gauge-fill': 'fuel',
  'road-horizon-fill': 'fuel',
  'wrench-fill': 'care',
  'tire-fill': 'care',
  'link-bold': 'care',
  'drop-fill': 'wash',
  'shield-check-fill': 'cover',
}

/**
 * A sentence in two tones: `<b>` for what matters, the rest stepping back, and
 * `<i>icon-name</i>` for a small tile in the middle of it. Written this way so a
 * translator can put the parts in whatever order their language wants.
 */
export function Say({
  children,
  variant = 'heading',
}: {
  children: string
  variant?: TextVariant
}) {
  const ink = useToneColor('ink')
  // Android would break `km/L` after the slash. The joiner has no width.
  const parts = children
    .replaceAll('/L', '/\u2060L')
    .split(/(<b>.*?<\/b>|<i>.*?<\/i>)/g)
    .filter(Boolean)
  const spoken = children
    .replace(/<i>.*?<\/i>/g, '')
    .replace(/<\/?b>/g, '')
    .replace(/ +/g, ' ')
  return (
    <Text variant={variant} tone="ink3" accessibilityLabel={spoken}>
      {parts.map((part, i) => {
        const strong = /^<b>(.*)<\/b>$/.exec(part)
        const icon = /^<i>(.*)<\/i>$/.exec(part)
        if (icon) {
          const name = icon[1] as IconName
          const look = groupTile[TILES[name] ?? 'other']
          return (
            <Fragment key={part + String(i)}>
              <View
                style={{
                  width: 27,
                  height: 27,
                  borderRadius: 9,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: look.background,
                  transform: [{ translateY: 5 }],
                }}
              >
                <Icon name={name} size={17} color={look.ink} />
              </View>
            </Fragment>
          )
        }
        return strong ? (
          <NativeText key={part + String(i)} style={{ color: ink }}>
            {strong[1]}
          </NativeText>
        ) : (
          part
        )
      })}
    </Text>
  )
}
