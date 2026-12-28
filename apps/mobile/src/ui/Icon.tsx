import { View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { type IconName, icons } from './icons.generated'
import { type Tone, useToneColor } from './Text'

export type { IconName }

/** Decorative: the words beside it already say the same thing. */
export function Icon({
  name,
  size = 22,
  tone = 'ink',
  color,
}: {
  name: IconName
  size?: number
  tone?: Tone
  color?: string
}) {
  const toned = useToneColor(tone)
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, flexShrink: 0 }}
    >
      <Svg width={size} height={size} viewBox="0 0 256 256">
        <Path d={icons[name]} fill={color ?? toned} />
      </Svg>
    </View>
  )
}
