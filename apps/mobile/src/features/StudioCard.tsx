import * as Linking from 'expo-linking'
import { useTranslation } from 'react-i18next'
import { Image, View } from 'react-native'
import { Card, Press, Row, Rows, Text, useToast } from '@/ui'

const STUDIO = 'https://hellotinkers.com'
/** The studio's own blue, by day and by night: it is their card, not ours. */
const COBALT = '#1A3AB5'

/** Their own sites pick the store this phone has. */
const APPS = [
  {
    key: 'ricecal',
    name: 'RiceCal',
    icon: require('../../assets/studio/ricecal.png'),
    download: 'https://ricecal.app/download',
  },
  {
    key: 'money2time',
    name: 'Money2Time',
    icon: require('../../assets/studio/money2time.png'),
    download: 'https://www.money2time.com/download',
  },
] as const

/**
 * Who makes Kete, and their other apps, in About. RiceCal and Money2Time have the
 * same card. The name is a drawing (`assets/studio`): no font has the two towers in it.
 */
export function StudioCard() {
  const { t } = useTranslation()
  const toast = useToast()
  const open = (url: string) =>
    void Linking.openURL(url).catch(() =>
      toast({ title: t('settings.studio.failed'), icon: 'warning-circle-fill' }),
    )
  return (
    <Card className="overflow-hidden p-0">
      <Press
        onPress={() => open(STUDIO)}
        accessibilityRole="link"
        accessibilityLabel={`${t('settings.studio.madeBy')} Hello Tinkers. ${t('settings.studio.about')}`}
        className="active:scale-100"
        style={{ backgroundColor: COBALT, overflow: 'hidden' }}
      >
        <View className="gap-2 py-5 pr-[124px] pl-[18px]">
          <Text variant="support" color="#FFFFFF">
            {t('settings.studio.madeBy')}
          </Text>
          <Image
            source={require('../../assets/studio/wordmark.png')}
            // Narrower on a narrow window, where the full size would run under the drawing.
            style={{ width: 172, maxWidth: '100%', height: 34 }}
            resizeMode="contain"
          />
          <Text variant="support" color="#FFFFFF">
            {t('settings.studio.about')}
          </Text>
        </View>
        <Image
          source={require('../../assets/studio/peeker.png')}
          // A point below the edge, which clips it: rounding left a line of blue under it.
          style={{ position: 'absolute', right: 14, bottom: -1, width: 104, height: 76 }}
        />
      </Press>
      <View className="px-[18px] py-1.5">
        <Rows>
          {APPS.map((app) => (
            <Row
              key={app.key}
              start={
                <Image
                  source={app.icon}
                  accessible={false}
                  style={{ width: 46, height: 46, borderRadius: 11 }}
                />
              }
              title={app.name}
              detail={t(`settings.studio.${app.key}`)}
              chevron
              onPress={() => open(app.download)}
            />
          ))}
        </Rows>
      </View>
    </Card>
  )
}
