import { FACES, type Face, PAINTS, type Vehicle } from '@kete/shared'
import { type ReactNode, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useWindowDimensions, View } from 'react-native'
import { faceSwatch, useTheme } from '@/theme'
import {
  Button,
  Dial,
  FacePanel,
  Icon,
  MAX_WIDTH,
  Plate,
  Press,
  Section,
  Sheet,
  SpinArt,
  Text,
} from '@/ui'
import { useCar } from '@/ui/car/library'

export type Styled = Pick<Vehicle, 'body' | 'look' | 'paint' | 'face' | 'plate' | 'ev_plate'>

/** The vehicle's colour and the home screen's, with the vehicle turning on its own panel above them. */
export function StyleEditor({
  vehicle,
  onChange,
}: {
  vehicle: Styled
  onChange: (next: Partial<Styled>) => void
}) {
  const { t } = useTranslation()
  const { scheme } = useTheme()
  const window = useWindowDimensions()
  const width = Math.min(window.width, MAX_WIDTH) - 40 - 28
  const spins = useCar(vehicle.look, vehicle.body) !== null
  const [anyColour, setAnyColour] = useState(false)
  const named = Object.values(PAINTS) as string[]

  return (
    <View className="gap-4">
      <FacePanel
        face={vehicle.face}
        className="overflow-hidden rounded-[36px] px-3.5 pt-[18px] pb-6"
      >
        <View className="px-1.5">
          <Plate plate={vehicle.plate} ev={vehicle.ev_plate} />
        </View>
        <View className="items-center pt-3">
          <Dial value={0.5} width={width}>
            <SpinArt vehicle={vehicle} width={width * 0.8} dark={scheme === 'dark'} />
          </Dial>
        </View>
        {spins ? (
          <View className="flex-row items-center justify-center gap-1.5 pt-1">
            <Icon name="hand-tap-fill" size={15} tone="ink2" />
            <Text variant="caption" tone="ink2">
              {t('vehicle.spin')}
            </Text>
          </View>
        ) : null}
      </FacePanel>
      <Section title={t('vehicle.paint')}>
        <Swatches>
          {(Object.entries(PAINTS) as [keyof typeof PAINTS, string][]).map(([name, hex]) => (
            <Swatch
              key={name}
              color={hex}
              label={t(`vehicle.paints.${name}`)}
              on={vehicle.paint === hex}
              onPress={() => onChange({ paint: hex })}
            />
          ))}
          {named.includes(vehicle.paint) ? null : (
            <Swatch
              color={vehicle.paint}
              label={t('vehicle.anyColour')}
              on
              onPress={() => setAnyColour(true)}
            />
          )}
          <Press
            onPress={() => setAnyColour(true)}
            accessibilityLabel={t('vehicle.anyColour')}
            className="items-center justify-center rounded-full bg-card"
            style={{ width: 50, height: 50 }}
          >
            <Icon name="plus-bold" size={20} />
          </Press>
        </Swatches>
      </Section>
      <Section title={t('vehicle.dial')}>
        <Swatches>
          {FACES.map((face: Face) => (
            <Swatch
              key={face}
              color={faceSwatch(face)}
              label={t(`vehicle.faces.${face}`)}
              on={vehicle.face === face}
              onPress={() => onChange({ face })}
            />
          ))}
        </Swatches>
      </Section>
      <ColourSheet
        open={anyColour}
        onClose={() => setAnyColour(false)}
        value={vehicle.paint}
        onChange={(paint) => onChange({ paint })}
      />
    </View>
  )
}

const Swatches = ({ children }: { children: ReactNode }) => (
  <View className="flex-row flex-wrap gap-x-3 gap-y-3">{children}</View>
)

function Swatch({
  color: fill,
  label,
  on,
  onPress,
  size = 50,
}: {
  color: string
  label: string
  on: boolean
  onPress: () => void
  size?: number
}) {
  const { color } = useTheme()
  return (
    <Press
      feel="tick"
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      className="items-center justify-center rounded-full"
      style={{ width: size, height: size, borderWidth: on ? 3 : 0, borderColor: color.ink }}
    >
      <View
        className="rounded-full"
        style={{
          width: size - (on ? 12 : 2),
          height: size - (on ? 12 : 2),
          backgroundColor: fill,
          borderWidth: 1,
          borderColor: color.line,
        }}
      />
    </Press>
  )
}

function hsl(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l)
  const channel = (n: number) => {
    const k = (n + h / 30) % 12
    return Math.round((l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`.toUpperCase()
}
/** Round the colour wheel in the depths car paint comes in, then the greys. */
const HUES = [0, 18, 34, 48, 75, 130, 165, 190, 212, 235, 270, 325]
const SHADES: [number, number][] = [
  [0.62, 0.78],
  [0.74, 0.56],
  [0.76, 0.4],
  [0.62, 0.22],
]
const GREYS = [
  '#FFFFFF',
  '#E4E6E9',
  '#BFC4CB',
  '#969DA7',
  '#6B727C',
  '#43494F',
  '#22262C',
  '#0C0E10',
]

function ColourSheet({
  open,
  onClose,
  value,
  onChange,
}: {
  open: boolean
  onClose: () => void
  value: string
  onChange: (hex: string) => void
}) {
  const { t } = useTranslation()
  const window = useWindowDimensions()
  const size = Math.floor((Math.min(window.width, MAX_WIDTH) - 40) / 6) - 6
  const all = useMemo(
    () => [
      ...GREYS.map((hex) => ({ hex, key: hex })),
      ...HUES.flatMap((h) => SHADES.map(([s, l]) => ({ hex: hsl(h, s, l), key: `${h}-${l}` }))),
    ],
    [],
  )
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('vehicle.anyColour')}
      footer={<Button title={t('done')} onPress={onClose} />}
    >
      <View className="flex-row flex-wrap gap-1.5 pb-2">
        {all.map(({ hex, key }) => (
          <Swatch
            key={key}
            size={size}
            color={hex}
            label={hex}
            on={hex === value}
            onPress={() => onChange(hex)}
          />
        ))}
      </View>
    </Sheet>
  )
}
