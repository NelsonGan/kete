import * as Linking from 'expo-linking'
import { useTranslation } from 'react-i18next'
import { Image, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { useTheme } from '@/theme'
import { Card, Press, Row, Rows, Text, useToast } from '@/ui'

const STUDIO = 'https://hellotinkers.com'

/** The dial round the studio's peeker: its box, and the ticks up to the needle and past it. */
const ART = { width: 140, height: 112 }
const ticks = (from: number, to: number) => {
  let path = ''
  for (let i = from; i <= to; i += 1) {
    const angle = Math.PI * (1 + i / 30)
    const at = (radius: number) =>
      `${(70 + radius * Math.cos(angle)).toFixed(1)} ${(112 + radius * Math.sin(angle)).toFixed(1)}`
    path += `M${at(i % 3 === 0 ? 55 : 58)}L${at(68)}`
  }
  return path
}
const ON = ticks(0, 20)
const OFF = ticks(21, 30)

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
 * same card, each in its own look: here the studio's peeker is the hub of the dial. The name
 * is a drawing (`assets/studio`): no font has the two towers in it.
 */
export function StudioCard() {
  const { t } = useTranslation()
  const toast = useToast()
  const { color, face, scheme } = useTheme()
  const day = scheme === 'light'
  const { panel, ink, ink2, on, off } = face('kuning')
  const open = (url: string) =>
    void Linking.openURL(url).catch(() =>
      toast({ title: t('settings.studio.failed'), icon: 'warning-circle-fill' }),
    )
  return (
    <Card className="overflow-hidden p-0">
      <Press
        onPress={() => open(STUDIO)}
        accessibilityRole="link"
        accessibilityLabel={`${t('settings.studio.madeBy')} Hello Tinkers. ${t('settings.studio.about')}. hellotinkers.com`}
        className="active:scale-100"
        style={{ backgroundColor: day ? panel : color.inset, overflow: 'hidden' }}
      >
        <View className="gap-2 py-5 pr-[152px] pl-[18px]">
          <Text variant="support" color={ink2}>
            {t('settings.studio.madeBy')}
          </Text>
          <Image
            source={require('../../assets/studio/wordmark.png')}
            // Narrower on a narrow window, where the full size would run under the drawing.
            style={{ width: 172, maxWidth: '100%', height: 34, tintColor: ink }}
            resizeMode="contain"
          />
          <Text variant="support" color={ink2}>
            {t('settings.studio.about')}
          </Text>
          <Text
            variant="support"
            color={ink}
            numberOfLines={1}
            adjustsFontSizeToFit
            style={{ textDecorationLine: 'underline' }}
          >
            hellotinkers.com
          </Text>
        </View>
        {/* A point below the edge, which clips it: rounding left a line of the panel under it. */}
        <View style={{ position: 'absolute', right: 8, bottom: -1, ...ART }}>
          <Svg {...ART}>
            <Path d={ON} stroke={on} strokeWidth={3} strokeLinecap="round" />
            <Path d={OFF} stroke={off} strokeWidth={3} strokeLinecap="round" />
          </Svg>
          <Image
            // By day its sign is a number plate: their yellow one is lost on ours.
            source={
              day
                ? require('../../assets/studio/peeker-day.png')
                : require('../../assets/studio/peeker.png')
            }
            style={{ position: 'absolute', ...ART }}
          />
        </View>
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
