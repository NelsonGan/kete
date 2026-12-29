import { PAINTS } from '@kete/shared'
import { useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useTranslation } from 'react-i18next'
import { useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useSession } from '@/data'
import { useTheme } from '@/theme'
import {
  Button,
  Column,
  Dial,
  FacePanel,
  Notice,
  OffFace,
  Text,
  TitleBanner,
  VehicleArt,
} from '@/ui'

const CAR = { body: 'hatch', paint: PAINTS.white } as const

/** One promise and one button. */
export default function Welcome() {
  const { t } = useTranslation()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const window = useWindowDimensions()
  const { ended, kept } = useSession()
  const { scheme } = useTheme()
  const width = Math.min(window.width, 520)
  // On a short phone the car gives way, never the words or the button.
  const roomy = window.height > 700
  return (
    <FacePanel face="kuning" className="flex-1" style={{ overflow: 'hidden' }}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <View
        className="flex-1"
        style={{ paddingTop: insets.top + 26, paddingBottom: Math.max(18, insets.bottom + 4) }}
      >
        <Column className="gap-4 px-7">
          <TitleBanner />
          <Text
            variant="title"
            accessibilityRole="header"
            style={{
              fontSize: roomy ? 46 : 38,
              lineHeight: roomy ? 49 : 41,
              letterSpacing: -2.2,
              marginTop: 14,
            }}
          >
            {t('welcome.title')}
          </Text>
          <Text tone="ink2" style={{ fontSize: 17.5, lineHeight: 25 }}>
            {t('welcome.detail')}
          </Text>
        </Column>
        <View className="min-h-0 flex-1 items-center justify-end overflow-hidden pb-6">
          <Dial value={0.72} width={width * 1.06}>
            <VehicleArt vehicle={CAR} width={width * 0.9} dark={scheme === 'dark'} />
          </Dial>
        </View>
        <OffFace>
          <Column className="gap-3 px-gutter">
            {ended || kept ? (
              <Notice
                icon="info-fill"
                title={t('signIn.ended')}
                detail={kept ? t('signIn.kept', { count: kept.unsent, email: kept.email }) : null}
              />
            ) : null}
            <Button title={t('welcome.start')} onPress={() => router.push('/sign-in')} />
          </Column>
        </OffFace>
        <Column className="px-8 pt-3">
          <Text variant="caption" tone="ink2" center>
            {t('welcome.independent')}
          </Text>
        </Column>
      </View>
    </FacePanel>
  )
}
