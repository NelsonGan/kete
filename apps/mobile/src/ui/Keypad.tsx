import { View } from 'react-native'
import { fonts, useTheme } from '@/theme'
import { Icon } from './Icon'
import { Press } from './Press'
import { Text } from './Text'
import { KEYS, type Key } from './typing'

/** Our own number pad: big enough for a thumb at a pump, and always the same height. */
export function Keypad({
  onKey,
  decimal = true,
  labels,
}: {
  onKey: (key: Key) => void
  decimal?: boolean
  labels: { back: string; point: string }
}) {
  const { color } = useTheme()
  return (
    <View className="gap-2">
      {[0, 3, 6, 9].map((row) => (
        <View key={row} className="flex-row gap-2">
          {KEYS.slice(row, row + 3).map((key) => {
            const hidden = key === '.' && !decimal
            return (
              <Press
                key={key}
                feel="tick"
                disabled={hidden}
                onPress={() => onKey(key)}
                accessibilityLabel={key === 'back' ? labels.back : key === '.' ? labels.point : key}
                className="h-[58px] flex-1 items-center justify-center rounded-[22px]"
                style={{ backgroundColor: hidden ? 'transparent' : color.card }}
              >
                {hidden ? null : key === 'back' ? (
                  <Icon name="backspace-fill" size={26} />
                ) : (
                  <Text
                    allowFontScaling={false}
                    style={{
                      fontFamily: fonts.wide,
                      fontSize: 24,
                      lineHeight: 28,
                      letterSpacing: -0.5,
                    }}
                  >
                    {key}
                  </Text>
                )}
              </Press>
            )
          })}
        </View>
      ))}
    </View>
  )
}
