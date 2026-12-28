import type { ChargePlace, CostGroup, Grade as GradeName } from '@kete/shared'
import { View } from 'react-native'
import { fonts, groupTile, INK, useTheme, YELLOW } from '@/theme'
import { Icon, type IconName } from './Icon'
import { Text } from './Text'

const GROUP_ICON: Record<CostGroup, IconName> = {
  fuel: 'gas-pump-fill',
  toll: 'letter-circle-p-fill',
  care: 'wrench-fill',
  cover: 'shield-check-fill',
  wash: 'drop-fill',
  other: 'tag-fill',
}
export const groupIcon = (group: CostGroup) => GROUP_ICON[group]

/** A category's tile, or a quiet one for anything else. */
export function Tile({
  group,
  icon,
  size = 46,
}: {
  group?: CostGroup
  icon?: IconName
  size?: number
}) {
  const { color } = useTheme()
  const look = group ? groupTile[group] : { background: color.inset, ink: color.ink }
  return (
    <View
      className="items-center justify-center"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.33,
        backgroundColor: look.background,
        flexShrink: 0,
      }}
    >
      <Icon
        name={icon ?? (group ? GROUP_ICON[group] : 'tag-fill')}
        size={size * 0.52}
        color={look.ink}
      />
    </View>
  )
}

const GRADES: Record<GradeName, { text: string; background: string; ink: string }> = {
  '95': { text: '95', background: YELLOW, ink: INK },
  '97': { text: '97', background: '#008055', ink: '#FFFFFF' },
  diesel: { text: 'D', background: '#15181D', ink: '#FFFFFF' },
}

/** Nozzles are round and take the colour of the pump's handle. */
export function Grade({
  grade,
  size = 34,
  inverted,
}: {
  grade: GradeName
  size?: number
  inverted?: boolean
}) {
  const look = GRADES[grade]
  return (
    <View
      className="items-center justify-center rounded-full"
      style={{
        width: size,
        height: size,
        backgroundColor: inverted ? look.ink : look.background,
        borderWidth: grade === 'diesel' ? 1.5 : 0,
        borderColor: 'rgba(255,255,255,0.22)',
      }}
    >
      <Text
        allowFontScaling={false}
        color={inverted ? look.background : look.ink}
        style={{ fontFamily: fonts.number, fontSize: size * 0.42, lineHeight: size * 0.48 }}
      >
        {look.text}
      </Text>
    </View>
  )
}
export const gradeLook = (grade: GradeName) => GRADES[grade]

/** Plugs are square. Home is yellow because it is the cheapest. */
export function Plug({ place, size = 34 }: { place: ChargePlace; size?: number }) {
  const { color } = useTheme()
  const look = {
    home: { background: YELLOW, ink: INK },
    ac: { background: color.fill, ink: color.ink },
    dc: { background: '#15181D', ink: YELLOW },
  }[place]
  return (
    <View
      className="items-center justify-center"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        backgroundColor: look.background,
        borderWidth: place === 'dc' ? 1.5 : 0,
        borderColor: 'rgba(255,255,255,0.2)',
      }}
    >
      {place === 'home' ? (
        <Icon name="house-simple-fill" size={size * 0.58} color={look.ink} />
      ) : (
        <Text
          allowFontScaling={false}
          color={look.ink}
          style={{ fontFamily: fonts.number, fontSize: size * 0.4, lineHeight: size * 0.46 }}
        >
          {place.toUpperCase()}
        </Text>
      )}
    </View>
  )
}

/** Station colours, with initials instead of anybody's logo. */
const BRANDS: Record<string, { text: string; background: string; ink: string }> = {
  petronas: { text: 'P', background: '#00A19C', ink: '#FFFFFF' },
  shell: { text: 'S', background: '#FBCE07', ink: '#C4161C' },
  petron: { text: 'Pn', background: '#1C3F94', ink: '#FFFFFF' },
  bhp: { text: 'BH', background: '#F26A21', ink: '#FFFFFF' },
  caltex: { text: 'C', background: '#D8262F', ink: '#FFFFFF' },
  five: { text: '5', background: '#E4002B', ink: '#FFFFFF' },
  gentari: { text: 'G', background: '#00B140', ink: '#FFFFFF' },
  chargev: { text: 'cE', background: '#0077C8', ink: '#FFFFFF' },
  jomcharge: { text: 'J', background: '#7AC143', ink: '#15181D' },
  tnb: { text: 'T', background: '#E2231A', ink: '#FFFFFF' },
  tesla: { text: 'T', background: '#15181D', ink: '#FFFFFF' },
}

export function Brand({
  brand,
  name,
  size = 40,
  icon,
}: {
  brand: string | null | undefined
  name?: string | null
  size?: number
  icon?: IconName
}) {
  const { color } = useTheme()
  const known = brand ? BRANDS[brand] : undefined
  const look = known ?? {
    text: (name ?? '').trim().charAt(0).toUpperCase(),
    background: color.fill,
    ink: color.ink,
  }
  return (
    <View
      className="items-center justify-center rounded-full"
      style={{ width: size, height: size, backgroundColor: look.background, flexShrink: 0 }}
    >
      {!known && (icon || !look.text) ? (
        <Icon name={icon ?? 'map-pin-fill'} size={size * 0.5} color={look.ink} />
      ) : (
        <Text
          allowFontScaling={false}
          color={look.ink}
          style={{
            fontFamily: fonts.bold,
            fontSize: size * 0.42,
            lineHeight: size * 0.52,
            letterSpacing: -0.5,
          }}
        >
          {look.text}
        </Text>
      )}
    </View>
  )
}

export type Telltale = 'red' | 'amber' | 'green' | 'blue'
const TELL: Record<
  Telltale,
  {
    icon: IconName
    ink: 'bad' | 'yellow-text' | 'ok' | 'info'
    tint: 'bad-tint' | 'yellow-tint' | 'ok-tint' | 'info-tint'
  }
> = {
  red: { icon: 'warning-octagon-fill', ink: 'bad', tint: 'bad-tint' },
  amber: { icon: 'warning-fill', ink: 'yellow-text', tint: 'yellow-tint' },
  green: { icon: 'check-circle-fill', ink: 'ok', tint: 'ok-tint' },
  blue: { icon: 'info-fill', ink: 'info', tint: 'info-tint' },
}

/** Same meaning as on the dashboard, and never colour alone: always an icon and words. */
export function Tag({
  light,
  title,
  icon,
}: {
  light: Telltale
  title: string
  icon?: IconName | null
}) {
  const { color } = useTheme()
  const look = TELL[light]
  return (
    <View
      className="flex-row items-center gap-1.5 self-start rounded-full pr-2.5 pl-2"
      style={{ height: 28, backgroundColor: color[look.tint] }}
    >
      {icon === null ? null : <Icon name={icon ?? look.icon} size={15} color={color[look.ink]} />}
      <Text
        color={color[look.ink]}
        maxFontSizeMultiplier={1.15}
        numberOfLines={1}
        style={{ fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 17 }}
      >
        {title}
      </Text>
    </View>
  )
}

const AVATARS = [
  { background: YELLOW, ink: INK },
  { background: '#1763E0', ink: '#FFFFFF' },
  { background: '#7A4FE0', ink: '#FFFFFF' },
  { background: '#D3301F', ink: '#FFFFFF' },
  { background: '#008055', ink: '#FFFFFF' },
  { background: '#F0562B', ink: INK },
]

export function Avatar({
  name,
  index = 0,
  size = 40,
}: {
  name: string
  index?: number
  size?: number
}) {
  const look = AVATARS[index % AVATARS.length] as (typeof AVATARS)[number]
  return (
    <View
      className="items-center justify-center rounded-full"
      style={{ width: size, height: size, backgroundColor: look.background, flexShrink: 0 }}
    >
      <Text
        allowFontScaling={false}
        color={look.ink}
        style={{ fontFamily: fonts.bold, fontSize: size * 0.42, lineHeight: size * 0.52 }}
      >
        {name.trim().charAt(0).toUpperCase() || '?'}
      </Text>
    </View>
  )
}
