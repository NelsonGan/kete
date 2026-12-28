import type { ReactNode } from 'react'
import { View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { fonts } from '@/theme'
import { Text } from './Text'

const BLACK = '#0B0C0E'
/** The strip on an electric plate. */
const LIME = '#8DBF22'

/** Height of one line. Everything else on a plate is a share of it. */
const LINE = { sm: 23, md: 32, lg: 42, xl: 84 } as const
/** Letters as tall as 56% of the plate, in fonts whose capitals are 70% of their size. */
const FONT = 0.56 / 0.7

export const plateFont = (ev?: boolean) => (ev ? fonts.plateEv : fonts.plate)
export const plateInk = (ev?: boolean) => (ev ? BLACK : '#FFFFFF')

/** Malaysia's flag as it is printed on the strip. */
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
      <Path
        fill="#FC0"
        d="M8.6 1.95L8.84 2.98L9.51 2.16L9.29 3.19L10.24 2.74L9.59 3.57L10.65 3.58L9.7 4.05L10.65 4.52L9.59 4.53L10.24 5.36L9.29 4.91L9.51 5.94L8.84 5.12L8.6 6.15L8.36 5.12L7.69 5.94L7.91 4.91L6.96 5.36L7.61 4.53L6.55 4.52L7.5 4.05L6.55 3.58L7.61 3.57L6.96 2.74L7.91 3.19L7.69 2.16L8.36 2.98Z"
      />
    </Svg>
  )
}

/**
 * The plate with nothing on it. An ordinary one is black. An electric one is white
 * in a black frame, with a lime strip that has the flag at the top and MAL at the
 * bottom, and a silver band beside it.
 */
export function PlateBlank({
  ev,
  height,
  line = height,
  error,
  children,
}: {
  ev?: boolean
  height: number
  /** The height of one line, where there are two. */
  line?: number
  /** The colour of the edge, when something is wrong with it. */
  error?: string | null
  children: ReactNode
}) {
  const radius = line * 0.19
  const frame = ev ? Math.max(1.5, line * 0.055) : 1
  const strip = line * 0.46
  return (
    <View
      className="flex-row overflow-hidden"
      style={{
        height,
        borderRadius: radius,
        backgroundColor: ev ? '#FFFFFF' : BLACK,
        borderWidth: error ? 3 : frame,
        borderColor: error ?? (ev ? BLACK : 'rgba(255,255,255,0.2)'),
      }}
    >
      {ev ? (
        <>
          <View
            className="items-center justify-between"
            style={{ width: strip, backgroundColor: LIME, paddingVertical: line * 0.09 }}
          >
            <View style={{ backgroundColor: '#FFFFFF', padding: Math.max(0.5, line * 0.012) }}>
              <Flag width={strip * 0.74} />
            </View>
            <Text
              color={BLACK}
              allowFontScaling={false}
              style={{
                fontFamily: fonts.bold,
                fontSize: strip * 0.36,
                lineHeight: strip * 0.38,
              }}
            >
              MAL
            </Text>
          </View>
          <View style={{ width: line * 0.055, backgroundColor: '#D5DADF' }} />
        </>
      ) : null}
      {children}
    </View>
  )
}

/** Letters over numbers, the way a motorcycle's plate is split. */
const inTwo = (plate: string): [string, string] | null => {
  const at = plate.indexOf(' ')
  return at > 0 ? [plate.slice(0, at), plate.slice(at + 1)] : null
}

/** A car is its plate, so its plate is drawn like the one on it. */
export function Plate({
  plate,
  ev,
  size = 'md',
  align = 'flex-start',
  stacked = false,
}: {
  plate: string
  ev?: boolean
  size?: keyof typeof LINE
  align?: 'flex-start' | 'center'
  /** In two rows, as most motorcycles wear it. */
  stacked?: boolean
}) {
  const line = LINE[size]
  const rows = (stacked && inTwo(plate)) || [plate]
  const font = line * FONT
  return (
    <View
      accessible
      accessibilityLabel={plate}
      // As wide as its letters, wherever it is put.
      style={{ flexShrink: 0, alignSelf: align, maxWidth: '100%' }}
    >
      <PlateBlank ev={ev} line={line} height={rows.length > 1 ? line * 1.72 : line}>
        <View
          className="shrink items-center justify-center"
          style={{ paddingHorizontal: line * 0.26 }}
        >
          {rows.map((row, i) => (
            <Text
              key={row}
              color={plateInk(ev)}
              allowFontScaling={false}
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{
                fontFamily: plateFont(ev),
                fontSize: font,
                lineHeight: font * 1.1,
                // The line keeps its room, or its letters are cut. The rows overlap instead.
                marginTop: i ? font * -0.27 : 0,
              }}
            >
              {row}
            </Text>
          ))}
        </View>
      </PlateBlank>
    </View>
  )
}
