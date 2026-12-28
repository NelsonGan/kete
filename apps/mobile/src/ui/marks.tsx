import type { ChargePlace, CostGroup, Grade as GradeName } from '@kete/shared'
import { View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { fonts, groupTile, INK, useTheme, YELLOW } from '@/theme'
import { Icon, type IconName } from './Icon'
import { Text } from './Text'

const PLATE = {
  sm: { font: 14.5, height: 23, radius: 5, pad: 7, strip: 14 },
  md: { font: 20, height: 32, radius: 7, pad: 10, strip: 20 },
  lg: { font: 26, height: 42, radius: 9, pad: 13, strip: 26 },
  xl: { font: 54, height: 84, radius: 14, pad: 22, strip: 44 },
} as const

/** Malaysia's flag as it is printed on a JPJePlate: small, so only its shapes. */
function Flag({ width }: { width: number }) {
  return (
    <Svg width={width} height={width / 2} viewBox="0 0 28 14">
      <Path fill="#fff" d="M0 0h28v14H0z" />
      <Path
        fill="#C00"
        d="M0 0h28v1H0zM0 2h28v1H0zM0 4h28v1H0zM0 6h28v1H0zM0 8h28v1H0zM0 10h28v1H0zM0 12h28v1H0z"
      />
      <Path fill="#010066" d="M0 0h14v8H0z" />
      <Path
        fill="#FC0"
        fillRule="evenodd"
        d="M6.2 1.2a2.9 2.9 0 1 0 0 5.7 3.25 3.25 0 1 1 0-5.7Z"
      />
    </Svg>
  )
}

/**
 * A car is its plate, so its plate is set like one: white on black, or the white
 * plate with a green strip that EVs carry.
 */
export function Plate({
  plate,
  ev,
  size = 'md',
  align = 'flex-start',
}: {
  plate: string
  ev?: boolean
  size?: keyof typeof PLATE
  align?: 'flex-start' | 'center'
}) {
  const s = PLATE[size]
  return (
    <View
      accessible
      accessibilityLabel={plate}
      className="flex-row items-center overflow-hidden"
      style={{
        height: s.height,
        borderRadius: s.radius,
        backgroundColor: ev ? '#FFFFFF' : '#0B0C0E',
        borderWidth: 1,
        borderColor: ev ? 'rgba(21,24,29,0.22)' : 'rgba(255,255,255,0.13)',
        // As wide as its letters, wherever it is put.
        flexShrink: 0,
        alignSelf: align,
      }}
    >
      {ev ? (
        <View
          className="h-full items-center justify-center"
          style={{ width: s.strip, gap: s.strip * 0.09, backgroundColor: '#0A7A43' }}
        >
          <Flag width={s.strip * 0.7} />
          <Text
            color="#FFFFFF"
            style={{ fontFamily: fonts.bold, fontSize: s.strip * 0.31, lineHeight: s.strip * 0.36 }}
            allowFontScaling={false}
          >
            MAL
          </Text>
        </View>
      ) : null}
      <Text
        color={ev ? '#0B0C0E' : '#FFFFFF'}
        allowFontScaling={false}
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{
          fontFamily: fonts.plate,
          fontSize: s.font,
          lineHeight: s.font * 1.14,
          letterSpacing: s.font * 0.012,
          paddingHorizontal: s.pad,
        }}
      >
        {plate}
      </Text>
    </View>
  )
}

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
        style={{ fontFamily: fonts.plate, fontSize: size * 0.42, lineHeight: size * 0.48 }}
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
          style={{ fontFamily: fonts.plate, fontSize: size * 0.4, lineHeight: size * 0.46 }}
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
