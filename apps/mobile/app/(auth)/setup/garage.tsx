import { FREE, type Vehicle } from '@kete/shared'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Alert, View } from 'react-native'
import { useActions, useCurrentVehicle, useVehicles } from '@/data'
import { Step } from '@/features/setup/Step'
import { useWords } from '@/features/words'
import { useTheme } from '@/theme'
import { Button, Card, Notice, Plate, RoundButton, Row, Rows, VehicleArt } from '@/ui'

/** What has been added so far, and room for another. */
export default function SetupGarage() {
  const { t } = useTranslation()
  const router = useRouter()
  const words = useWords()
  const { scheme } = useTheme()
  const { write } = useActions()
  const vehicles = useVehicles()
  const [, choose] = useCurrentVehicle()
  const remove = (v: Vehicle) =>
    Alert.alert(t('vehicle.removeTitle', { plate: v.plate }), undefined, [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: () => {
          write({ table: 'vehicle', del: { id: v.id, garage_id: v.garage_id } })
          if (vehicles.length === 1) router.replace('/setup/vehicle')
        },
      },
    ])
  return (
    <Step
      step="garage"
      title={t('vehicle.switch')}
      footer={
        <Button
          title={t('next')}
          disabled={!vehicles.length}
          onPress={() => {
            // The first one added is the one they came for, so the app opens on it.
            if (vehicles[0]) choose(vehicles[0].id)
            router.push('/setup/tracks')
          }}
        />
      }
    >
      <Card className="py-1.5">
        <Rows>
          {vehicles.map((v) => (
            <Row
              key={v.id}
              start={
                <View className="w-[104px] items-center">
                  <VehicleArt vehicle={v} width={102} dark={scheme === 'dark'} />
                </View>
              }
              title={
                <View className="items-start">
                  <Plate plate={v.plate} ev={v.ev_plate} size="sm" />
                </View>
              }
              detail={[words.vehicle(v), v.year].filter(Boolean).join(', ')}
              end={
                <RoundButton
                  look="quiet"
                  icon="trash-fill"
                  label={`${t('delete')}, ${v.plate}`}
                  onPress={() => remove(v)}
                />
              }
            />
          ))}
        </Rows>
      </Card>
      {vehicles.length < FREE.vehicles ? (
        <Button
          look="card"
          icon="plus-bold"
          title={t('setup.another')}
          onPress={() => router.push('/setup/vehicle')}
        />
      ) : (
        <Notice
          icon="garage-fill"
          title={t('vehicle.limitTitle')}
          detail={t('vehicle.limitDetail')}
        />
      )}
    </Step>
  )
}
