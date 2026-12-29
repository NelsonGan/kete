import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useCurrentVehicle } from '@/data'
import { Card, Row, Rows, Screen, Tile, TopBar } from '@/ui'

export default function Tools() {
  const { t } = useTranslation()
  const router = useRouter()
  const [vehicle] = useCurrentVehicle()
  return (
    <Screen bar={<TopBar title={t('tools.title')} />}>
      <Card className="py-1.5">
        <Rows>
          <Row
            start={<Tile icon="bank-fill" />}
            title={t('tools.loan')}
            detail={t('tools.loanDetail')}
            chevron
            onPress={() => router.push('/tools/loan')}
          />
          <Row
            start={<Tile icon="shield-check-fill" />}
            title={t('tools.roadTax')}
            detail={t('tools.roadTaxDetail')}
            chevron
            onPress={() => router.push('/tools/road-tax')}
          />
          <Row
            start={<Tile icon="gas-pump-fill" />}
            title={t('tools.drive')}
            detail={t('tools.driveDetail')}
            chevron
            onPress={() => router.push('/tools/drive')}
          />
          {vehicle ? (
            <Row
              start={<Tile icon="coins-fill" />}
              title={t('garage.dayCost')}
              detail={t('garage.dayCostDetail')}
              chevron
              onPress={() => router.push('/day')}
            />
          ) : null}
        </Rows>
      </Card>
    </Screen>
  )
}
