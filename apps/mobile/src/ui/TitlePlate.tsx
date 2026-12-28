import { Image } from 'expo-image'
import { useTheme } from '@/theme'

const PLATES = {
  light: require('../../assets/brand/title.webp'),
  dark: require('../../assets/brand/title-night.webp'),
}

/** kete.my on a long number plate, for the top of a screen. `Logo` is the name in passing. */
export function TitlePlate({ height = 42 }: { height?: number }) {
  const { scheme } = useTheme()
  return (
    <Image
      source={PLATES[scheme]}
      style={{ height, width: (height * 1080) / 256 }}
      contentFit="contain"
      accessible
      accessibilityRole="image"
      accessibilityLabel="kete.my"
    />
  )
}
