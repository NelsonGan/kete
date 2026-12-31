import type { Paint } from '@kete/shared'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useWindowDimensions, View } from 'react-native'
import { useTheme } from '@/theme'
import { Button, Icon, MAX_WIDTH, Press, Sheet, Swatch, Swatches } from '@/ui'

export type ColourName = Paint | 'gold' | 'bronze'

/** The usual colours for something, and any other behind the plus. */
export function Colours({
  colours,
  value,
  onChange,
  original,
}: {
  colours: Partial<Record<ColourName, string>>
  value: string | null
  onChange: (hex: string | null) => void
  /** Starts with the one it came with, which is no colour at all. */
  original?: boolean
}) {
  const { t } = useTranslation()
  const { color } = useTheme()
  const [any, setAny] = useState(false)
  const named = Object.entries(colours) as [ColourName, string][]
  return (
    <>
      <Swatches>
        {original ? (
          <Swatch
            color={color.card}
            label={t('studio.original')}
            icon={{ name: 'arrow-counter-clockwise-bold', color: color.ink2 }}
            on={value === null}
            onPress={() => onChange(null)}
          />
        ) : null}
        {named.map(([name, hex]) => (
          <Swatch
            key={name}
            color={hex}
            label={t(`vehicle.paints.${name}`)}
            on={value === hex}
            onPress={() => onChange(hex)}
          />
        ))}
        {value === null || named.some(([, hex]) => hex === value) ? null : (
          <Swatch color={value} label={t('vehicle.anyColour')} on onPress={() => setAny(true)} />
        )}
        <Press
          onPress={() => setAny(true)}
          accessibilityLabel={t('vehicle.anyColour')}
          className="items-center justify-center rounded-full bg-card"
          style={{ width: 50, height: 50 }}
        >
          <Icon name="plus-bold" size={20} />
        </Press>
      </Swatches>
      <ColourSheet open={any} onClose={() => setAny(false)} value={value} onChange={onChange} />
    </>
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
  value: string | null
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
