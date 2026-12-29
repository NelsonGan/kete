import type { ServicePlan, ServicePriceList } from '@kete/shared'
import { useTranslation } from 'react-i18next'
import { Linking, View } from 'react-native'
import { loadServicePrices } from '@/data'
import { longDate } from '@/lib/dates'
import { Button, Sheet, Text } from '@/ui'

/** Whose prices these are, from when, and the maker's own list to check them against. */
export function AboutPrices({
  about,
  open,
  onClose,
}: {
  about: ServicePriceList | ServicePlan
  open: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { checked } = loadServicePrices()
  const { make, date, source } = about
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('care.aboutPrices')}
      footer={<Button title={t('care.source')} onPress={() => void Linking.openURL(source)} />}
    >
      <View className="gap-2">
        <Text>{t('care.pricesNote', { make })}</Text>
        <Text tone="ink2">
          {date?.length === 10
            ? t('care.priceFrom', { date: longDate(date) })
            : t('care.priceChecked', { date: longDate(checked) })}
        </Text>
      </View>
    </Sheet>
  )
}
