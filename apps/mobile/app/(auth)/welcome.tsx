import { PAINTS } from '@kete/shared'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useSession, useVehicles } from '@/data'
import { useSetupStep } from '@/features/setup/useSetupStep'
import { chooseLanguage, LANGUAGES, useLanguage } from '@/i18n'
import { joinWaiting } from '@/lib/pending-join'
import { useTheme } from '@/theme'
import {
  Button,
  Column,
  Dial,
  FacePanel,
  Notice,
  OffFace,
  Segmented,
  Text,
  TitleBanner,
  useStatusBar,
  VehicleArt,
} from '@/ui'

const CAR = { body: 'hatch', paint: PAINTS.white } as const

/** One promise, then setting it up. Signing in comes after, once there is something to keep. */
export default function Welcome() {
  const { t } = useTranslation()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const window = useWindowDimensions()
  const { ended, kept, returning } = useSession()
  const { scheme } = useTheme()
  useStatusBar(scheme === 'dark')
  const language = useLanguage()
  const begun = useVehicles().length > 0
  const back = ended || kept !== null
  // Somebody who has signed out is not new, and would count as one more who left.
  useSetupStep('welcome', !back && !returning)
  const signIn = () => router.push('/sign-in')
  const start = () =>
    // Somebody invited to a garage already has their vehicles in it.
    router.push(joinWaiting() ? '/sign-in' : begun ? '/setup/garage' : '/setup/vehicle')
  const width = Math.min(window.width, 520)
  // On a short phone the car gives way, never the words or the button.
  const roomy = window.height > 700
  return (
    <FacePanel face="kuning" className="flex-1" style={{ overflow: 'hidden' }}>
      <View
        className="flex-1"
        style={{ paddingTop: insets.top + 26, paddingBottom: Math.max(18, insets.bottom + 4) }}
      >
        <Column className="gap-4 px-7">
          <TitleBanner />
          <View className="self-start">
            <Segmented
              size="sm"
              value={language}
              onChange={chooseLanguage}
              options={LANGUAGES.map((l) => ({ value: l, title: t(`settings.languages.${l}`) }))}
            />
          </View>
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
            {back ? (
              <Notice
                icon="info-fill"
                title={t('signIn.ended')}
                detail={kept ? t('signIn.kept', { count: kept.unsent, email: kept.email }) : null}
              />
            ) : null}
            <Button
              title={t(back ? 'signIn.title' : 'welcome.start')}
              onPress={back ? signIn : start}
            />
          </Column>
        </OffFace>
        {back ? null : (
          <Column className="px-gutter pt-2.5">
            <Button look="face-quiet" title={t('welcome.haveAccount')} onPress={signIn} />
          </Column>
        )}
        <Column className="px-8 pt-3">
          <Text variant="caption" tone="ink2" center>
            {t('welcome.independent')}
          </Text>
        </Column>
      </View>
    </FacePanel>
  )
}
