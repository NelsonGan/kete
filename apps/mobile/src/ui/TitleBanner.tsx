import { Image } from 'expo-image'
import { useTheme } from '@/theme'

const TITLES = {
  light: require('../../assets/brand/title.webp'),
  dark: require('../../assets/brand/title-night.webp'),
}

/** The app icon and kete.my, for the top of a screen. `Logo` is the name in passing. */
export function TitleBanner({ height = 48 }: { height?: number }) {
  const { scheme } = useTheme()
  return (
    <Image
      source={TITLES[scheme]}
      style={{ height, width: (height * 1016) / 256 }}
      contentFit="contain"
      accessible
      accessibilityRole="image"
      accessibilityLabel="kete.my"
    />
  )
}
