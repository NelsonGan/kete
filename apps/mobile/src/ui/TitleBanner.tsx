import { Image } from 'expo-image'

/** The car and kete.my on a yellow banner, for the top of a screen. `Logo` is the name in passing. */
export function TitleBanner({ height = 42 }: { height?: number }) {
  return (
    <Image
      source={require('../../assets/brand/title.webp')}
      style={{ height, width: (height * 1080) / 256 }}
      contentFit="contain"
      accessible
      accessibilityRole="image"
      accessibilityLabel="kete.my"
    />
  )
}
