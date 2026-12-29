import type { ImageSourcePropType } from 'react-native'

/**
 * The signs people look for on the road. Each belongs to its company and is only
 * used to say whose station, charger or map this is.
 */
export const BRAND_LOGOS: Record<string, ImageSourcePropType> = {
  bhp: require('../../assets/brands/bhp.webp'),
  caltex: require('../../assets/brands/caltex.webp'),
  chargesini: require('../../assets/brands/chargesini.webp'),
  chargev: require('../../assets/brands/chargev.webp'),
  dchandal: require('../../assets/brands/dchandal.webp'),
  five: require('../../assets/brands/five.webp'),
  gentari: require('../../assets/brands/gentari.webp'),
  jomcharge: require('../../assets/brands/jomcharge.webp'),
  petron: require('../../assets/brands/petron.webp'),
  petronas: require('../../assets/brands/petronas.webp'),
  shell: require('../../assets/brands/shell.webp'),
  tesla: require('../../assets/brands/tesla.webp'),
  tnb: require('../../assets/brands/tnb.webp'),
}

export const DISCORD_LOGO: ImageSourcePropType = require('../../assets/brands/discord.webp')

export const MAP_LOGOS = {
  waze: require('../../assets/brands/waze.webp'),
  google: require('../../assets/brands/google-maps.webp'),
  apple: require('../../assets/brands/apple-maps.webp'),
} satisfies Record<string, ImageSourcePropType>
