import { Stack, useRouter } from 'expo-router'
import { useCallback, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useSession } from '@/data'
import { useKeepCurrent } from '@/data/current'
import { GarageProvider } from '@/data/garage'
import { sendUploads, sweepStaged } from '@/data/media'
import { useSetupArrival } from '@/data/setup'
import { useTrialNotice } from '@/features/pro/useTrialNotice'
import { useWaitingPurchase } from '@/features/purchase'
import { useReminderPlan } from '@/features/reminders/useReminderPlan'
import { useFirstPaywall } from '@/features/setup/useFirstPaywall'
import { useSharedIn } from '@/features/share-in/useSharedIn'
import { useDailyActive } from '@/features/useDailyActive'
import { useWidgets } from '@/features/widgets/useWidgets'
import { onNoticeTap } from '@/lib/notify'
import { useOnline } from '@/lib/online'
import { onJoin, takeJoin } from '@/lib/pending-join'
import { useTheme } from '@/theme'
import { useToast } from '@/ui'

export const unstable_settings = { anchor: '(tabs)' }

export default function AppLayout() {
  const { user } = useSession()
  const { t } = useTranslation()
  const toast = useToast()
  const router = useRouter()
  const onRefused = useCallback(
    () =>
      toast({
        title: t('sync.local'),
        icon: 'warning-circle-fill',
        action: { title: t('tabs.dash'), onPress: () => router.push('/') },
      }),
    [toast, t, router],
  )
  if (!user) return null
  return (
    <GarageProvider key={user.id} userId={user.id} onRefused={onRefused}>
      <Behind userId={user.id} />
      <Screens />
    </GarageProvider>
  )
}

/** What runs behind every screen and shows nothing. */
function Behind({ userId }: { userId: string }) {
  const router = useRouter()
  const online = useOnline()
  // Before the setup arrives, while an empty garage still says the account is new.
  useFirstPaywall(userId)
  useSetupArrival(userId)
  useKeepCurrent()
  useReminderPlan()
  useSharedIn()
  useWidgets()
  useDailyActive()
  useWaitingPurchase(userId)
  useTrialNotice(userId)
  useEffect(() => sweepStaged(), [])
  useEffect(() => {
    if (online) void sendUploads()
  }, [online])
  useEffect(() => onNoticeTap((url) => router.push(url as '/')), [router])
  useEffect(() => {
    const open = () => {
      const code = takeJoin()
      if (code) router.push({ pathname: '/join/[code]', params: { code } })
    }
    open()
    let timer: ReturnType<typeof setTimeout> | undefined
    // The link itself goes to the dash. This waits for it to land first.
    const stop = onJoin(() => {
      clearTimeout(timer)
      timer = setTimeout(open, 500)
    })
    return () => {
      stop()
      clearTimeout(timer)
    }
  }, [router])
  return null
}

/** Drawn over the screen that opened it. */
const OVER = {
  presentation: 'transparentModal',
  animation: 'fade',
  contentStyle: { backgroundColor: 'transparent' },
} as const
const MADE = { animation: 'slide_from_bottom' } as const

function Screens() {
  const { color } = useTheme()
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.canvas } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="add" options={OVER} />
      {/* Its sheet slides and dims by itself. */}
      <Stack.Screen name="log/odometer" options={{ ...OVER, animation: 'none' }} />
      <Stack.Screen name="scan" options={{ presentation: 'fullScreenModal' }} />
      <Stack.Screen name="settings/pro" options={MADE} />
    </Stack>
  )
}
