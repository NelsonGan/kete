import { FACES, type Face, PAINTS, type Vehicle } from '@kete/shared'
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
  Section,
  SpinArt,
  Swatch,
  Swatches,
  Text,
} from '@/ui'
import { useCar } from '@/ui/car/library'
import { Colours } from './Colours'

export type Styled = Pick<
  Vehicle,
  'body' | 'look' | 'paint' | 'custom' | 'face' | 'plate' | 'ev_plate'
>

/** The vehicle's colour and the home screen's, with the vehicle turning on its own panel above them. */
export function StyleEditor({
  vehicle,
  onChange,
  onCustomise,
}: {
  vehicle: Styled
  onChange: (next: Partial<Styled>) => void
  /** Opens the studio, which has the paint too. Without it the paint is chosen here. */
  onCustomise?: () => void
}) {
  const { t } = useTranslation()
  const { scheme } = useTheme()
  const window = useWindowDimensions()
  const width = Math.min(window.width, MAX_WIDTH) - 40 - 28
  const spins = useCar(vehicle.look, vehicle.body) !== null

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
        {onCustomise ? (
          <View className="items-center pt-3">
            <Button
              title={t('studio.title')}
              icon="paint-brush-broad-fill"
              look="face"
              size="md"
              onPress={onCustomise}
            />
          </View>
        ) : spins ? (
          <View className="flex-row items-center justify-center gap-1.5 pt-1">
            <Icon name="hand-tap-fill" size={15} tone="ink2" />
            <Text variant="caption" tone="ink2">
              {t('vehicle.spin')}
            </Text>
          </View>
        ) : null}
      </FacePanel>
      {onCustomise ? null : (
        <Section title={t('vehicle.paint')}>
          <Colours
            colours={PAINTS}
            value={vehicle.paint}
            onChange={(paint) => paint && onChange({ paint })}
          />
        </Section>
      )}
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
    </View>
  )
}
