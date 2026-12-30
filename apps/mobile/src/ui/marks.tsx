import type { ChargePlace, CostGroup, Grade as GradeName, UseMark } from '@kete/shared'
import { Image, View } from 'react-native'
import { fonts, groupTile, INK, useTheme, YELLOW } from '@/theme'
import { Icon, type IconName } from './Icon'
import { BRAND_LOGOS } from './logos'
import { Text } from './Text'

export const GROUP_ICON: Record<CostGroup, IconName> = {
  fuel: 'gas-pump-fill',
  toll: 'road-horizon-fill',
  care: 'wrench-fill',
  cover: 'shield-check-fill',
  wash: 'drop-fill',
  other: 'tag-fill',
}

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

/** Whether there is a sign to show for this brand, and not only a first letter. */
export const hasLogo = (brand: string | null | undefined) => Boolean(brand && BRAND_LOGOS[brand])

/** The station's own sign, or what kind of place it is. */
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
  const logo = brand ? BRAND_LOGOS[brand] : undefined
  const letter = (name ?? '').trim().charAt(0).toUpperCase()
  if (logo) {
    return (
      <Image
        source={logo}
        accessible={false}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 1,
          borderColor: color.line,
          flexShrink: 0,
        }}
      />
    )
  }
  return (
    <View
      className="items-center justify-center rounded-full"
      style={{ width: size, height: size, backgroundColor: color.fill, flexShrink: 0 }}
    >
      {icon || !letter ? (
        <Icon name={icon ?? 'map-pin-fill'} size={size * 0.5} />
      ) : (
        <Text
          allowFontScaling={false}
          style={{
            fontFamily: fonts.bold,
            fontSize: size * 0.42,
            lineHeight: size * 0.52,
            letterSpacing: -0.5,
          }}
        >
          {letter}
        </Text>
      )}
    </View>
  )
}

type Telltale = 'red' | 'amber' | 'green' | 'blue'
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

/** What a fill did to a litre, green or red against the average and grey when it is close. */
export function UseTag({ mark, title, best }: { mark: UseMark; title: string; best?: boolean }) {
  const { color } = useTheme()
  const look = {
    better: { ink: color.ok, tint: color['ok-tint'], icon: 'caret-up-bold' },
    worse: { ink: color.bad, tint: color['bad-tint'], icon: 'caret-down-bold' },
    usual: { ink: color.ink2, tint: color.fill, icon: null },
  }[mark] as { ink: string; tint: string; icon: IconName | null }
  const icon = best ? 'star-fill' : look.icon
  return (
    <View
      className="flex-row items-center gap-1 rounded-full px-2"
      style={{ height: 24, backgroundColor: look.tint }}
    >
      {icon ? <Icon name={icon} size={12} color={look.ink} /> : null}
      <Text
        color={look.ink}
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
