import '../global.css'
import '@/i18n'
import { setRandomSource } from '@kete/shared'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { getRandomValues } from 'expo-crypto'
import { type ErrorBoundaryProps, Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { useCallback, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { LogBox, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { forgetCurrent } from '@/data/current'
import { forgetAnswers, persister, queryClient } from '@/data/queries'
import { SessionProvider, useSession } from '@/data/session'
import { setCharging } from '@/features/charging/session'
import { forgetFillContexts } from '@/features/insights/fill'
import { takeDraft } from '@/features/log/draft'
import { saveSpot } from '@/features/park/spot'
import { reportError } from '@/lib/errors'
import { forgetPosition } from '@/lib/location'
import { cancelAll } from '@/lib/notify'
import { watchConnection } from '@/lib/online'
import '@/features/reminders/prices'
import { forgetShared } from '@/features/share-in/useSharedIn'
import { forgetPictures } from '@/features/widgets/pictures'
import { forgetWidgets } from '@/features/widgets/prefs'
import { clearWidgets } from '@/features/widgets/publish'
import { startUpdateChecks } from '@/lib/ota'
import { forgetInvited } from '@/lib/pending-join'
import { startPostHog } from '@/lib/posthog'
import { forgetBuyer } from '@/lib/purchases'
import { ThemeProvider, useTheme } from '@/theme'
import { Button, Empty, ToastProvider } from '@/ui'

// An unsigned simulator build has no keychain, which is the only reason this is said.
LogBox.ignoreLogs(['[expo-notifications] Error reading persisted server registration info'])
setRandomSource((bytes) => getRandomValues(bytes))
startPostHog()
watchConnection()
void SplashScreen.preventAutoHideAsync().catch(() => undefined)

/** Answers cached by an older app may have an older shape. Bump to start again. */
const CACHE = '1'

export default function RootLayout() {
  useEffect(() => startUpdateChecks(), [])
  const onLeave = useCallback(() => {
    forgetCurrent()
    // A photo or a sentence on its way to a form is the last account's too.
    forgetShared()
    takeDraft()
    forgetPosition()
    forgetInvited()
    forgetFillContexts()
    saveSpot(null)
    setCharging(null)
    forgetAnswers()
    void forgetBuyer()
    clearWidgets()
    forgetPictures()
    forgetWidgets()
    void cancelAll()
  }, [])
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <KeyboardProvider>
          <ThemeProvider>
            <PersistQueryClientProvider
              client={queryClient}
              persistOptions={{ persister, buster: CACHE, maxAge: 30 * 86_400_000 }}
            >
              <SessionProvider onLeave={onLeave}>
                <ToastProvider>
                  <Routes />
                </ToastProvider>
              </SessionProvider>
            </PersistQueryClientProvider>
          </ThemeProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}

function Routes() {
  const { user } = useSession()
  const { color } = useTheme()
  useEffect(() => void SplashScreen.hideAsync().catch(() => undefined), [])
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.canvas } }}>
      <Stack.Protected guard={user !== null}>
        <Stack.Screen name="(app)" options={{ animation: 'fade' }} />
      </Stack.Protected>
      <Stack.Protected guard={user === null}>
        <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
      </Stack.Protected>
    </Stack>
  )
}

/** A screen that breaks says so and offers itself again. The rest of the app carries on. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation()
  useEffect(() => reportError(error, { where: 'screen' }), [error])
  return (
    <ThemeProvider>
      <View className="flex-1 justify-center bg-canvas px-gutter">
        <Empty icon="warning-fill" title={t('somethingWrong')}>
          <Button title={t('retry')} onPress={() => void retry()} />
        </Empty>
      </View>
    </ThemeProvider>
  )
}
