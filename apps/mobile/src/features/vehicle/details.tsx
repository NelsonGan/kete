import {
  BODIES,
  type Body,
  type ChargePlace,
  type Grade as GradeName,
  type Power,
  type VehicleKind,
} from '@kete/shared'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useTheme } from '@/theme'
import { Grade, Icon, Plug, Press, Text, TileGrid } from '@/ui'

const CAR_BODIES = BODIES.slice(0, 9) as readonly Body[]
const MOTO_BODIES = BODIES.slice(9) as readonly Body[]
const bodiesOf = (kind: VehicleKind) => (kind === 'car' ? CAR_BODIES : MOTO_BODIES)

/** One of a few, each with its mark over its name. */
function MarkTile({
  on,
  title,
  mark,
  onPress,
}: {
  on: boolean
  title: string
  mark: ReactNode
  onPress: () => void
}) {
  const { color } = useTheme()
  return (
    <Press
      feel="tick"
      onPress={onPress}
      accessibilityLabel={title}
      accessibilityState={{ selected: on }}
      className="h-[104px] flex-1 items-center justify-center gap-2 rounded-[22px]"
      style={{
        backgroundColor: color.card,
        borderWidth: 2.5,
        borderColor: on ? color.ink : 'transparent',
      }}
    >
      {mark}
      <Text variant="small" numberOfLines={1} maxFontSizeMultiplier={1.1}>
        {title}
      </Text>
    </Press>
  )
}

export type Goes = GradeName | 'electric'

/** What can go in it. A known engine leaves petrol its two grades and the others no choice. */
export const goesFor = (kind: VehicleKind, known: Power | null): readonly Goes[] =>
  known === 'ev'
    ? ['electric']
    : known === 'diesel'
      ? ['diesel']
      : known
        ? ['95', '97']
        : kind === 'motorcycle'
          ? ['95', '97', 'electric']
          : ['95', '97', 'diesel', 'electric']

export function GoesIn({
  value,
  onChange,
  choices,
}: {
  value: Goes
  onChange: (value: Goes) => void
  choices: readonly Goes[]
}) {
  const { t } = useTranslation()
  const { color } = useTheme()
  return (
    <View className="flex-row gap-2">
      {choices.map((g) => (
        <MarkTile
          key={g}
          on={value === g}
          onPress={() => onChange(g)}
          title={g === 'electric' ? t('vehicle.electric') : t(`grades.${g}`)}
          mark={
            g === 'electric' ? (
              <View
                className="items-center justify-center rounded-full"
                style={{ width: 44, height: 44, backgroundColor: color.fill }}
              >
                <Icon name="lightning-fill" size={24} />
              </View>
            ) : (
              <Grade grade={g} size={44} />
            )
          }
        />
      ))}
    </View>
  )
}

export function ChargesAt({
  value,
  onChange,
}: {
  value: ChargePlace
  onChange: (value: ChargePlace) => void
}) {
  const { t } = useTranslation()
  const names = {
    home: 'vehicle.homeOption',
    ac: 'vehicle.acOption',
    dc: 'vehicle.dcOption',
  } as const
  return (
    <View className="flex-row gap-2.5">
      {(['home', 'ac', 'dc'] as const).map((p) => (
        <MarkTile
          key={p}
          on={value === p}
          onPress={() => onChange(p)}
          title={t(names[p])}
          mark={<Plug place={p} size={44} />}
        />
      ))}
    </View>
  )
}

export function BodyPicker({
  kind,
  value,
  onChange,
}: {
  kind: VehicleKind
  value: Body
  onChange: (body: Body) => void
}) {
  const { t } = useTranslation()
  const { color } = useTheme()
  return (
    <TileGrid columns={3}>
      {bodiesOf(kind).map((body) => {
        const on = body === value
        return (
          <Press
            key={body}
            feel="tick"
            onPress={() => onChange(body)}
            accessibilityState={{ selected: on }}
            accessibilityLabel={t(`bodies.${body}`)}
            className="h-12 flex-1 items-center justify-center rounded-[18px] px-1"
            style={{ backgroundColor: on ? color.cta : color.card }}
          >
            <Text variant="small" color={on ? color['on-cta'] : color.ink} numberOfLines={1}>
              {t(`bodies.${body}`)}
            </Text>
          </Press>
        )
      })}
    </TileGrid>
  )
}

/** What a choice of fuel does to the engine it is in. */
export function powerFor(goes: Goes, before: Power): Power {
  if (goes === 'electric') return 'ev'
  if (goes === 'diesel') return 'diesel'
  return before === 'hybrid' || before === 'phev' ? before : 'petrol'
}
