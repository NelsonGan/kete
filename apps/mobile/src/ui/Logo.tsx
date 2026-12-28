import { View } from 'react-native'
import Svg, { G, Path } from 'react-native-svg'
import { fonts } from '@/theme'
import { Text, useToneColor } from './Text'

/** The name with three ticks off the dial. Drawn, so it takes the ink of whatever it is on. */
export function Logo({ height = 31, color }: { height?: number; color?: string }) {
  const ink = useToneColor('ink')
  const scale = height / 41.7
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Kete"
      style={{ height, width: 95 * scale }}
    >
      <Text
        allowFontScaling={false}
        color={color ?? ink}
        style={{
          fontFamily: fonts.wide,
          fontSize: 38 * scale,
          lineHeight: height * 1.1,
          letterSpacing: -2.1 * scale,
          marginLeft: -2 * scale,
        }}
      >
        kete
      </Text>
      <Svg
        width={95 * scale}
        height={height}
        viewBox="2 -1.2 95 41.7"
        style={{ position: 'absolute' }}
      >
        <G
          stroke={color ?? ink}
          strokeWidth={3.4}
          strokeLinecap="round"
          transform="translate(84 17.5)"
        >
          <Path transform="rotate(-78)" d="M7.5 0h5.5" />
          <Path transform="rotate(-45)" d="M7.5 0h5.5" />
          <Path transform="rotate(-12)" d="M7.5 0h5.5" />
        </G>
      </Svg>
    </View>
  )
}
