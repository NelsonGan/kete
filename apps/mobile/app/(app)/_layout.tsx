import { Stack, useRouter } from 'expo-router'
import { useCallback, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useSession } from '@/data'
import { GarageProvider } from '@/data/garage'
import { sendUploads, sweepStaged } from '@/data/media'
import type { Refusal } from '@/data/replica'
import { useReminderPlan } from '@/features/reminders/useReminderPlan'
import { useSharedIn } from '@/features/share-in/useSharedIn'
import { useDailyActive } from '@/features/useDailyActive'
import { useWidgetSnapshot } from '@/features/widgets/useWidgetSnapshot'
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
    (refusal: Refusal) => {
      if (refusal.code === 'vehicle_limit') {
        toast({
          title: t('vehicle.limitTitle'),
          icon: 'warning-circle-fill',
          action: { title: t('pro.title'), onPress: () => router.push('/settings/pro') },
        })
      } else {
        toast({ title: t('somethingWrong'), icon: 'warning-circle-fill' })
      }
    },
    [toast, t, router],
  )
  if (!user) return null
  return (
    <GarageProvider key={user.id} userId={user.id} onRefused={onRefused}>
      <Behind />
      <Screens />
    </GarageProvider>
  )
}

/** What runs behind every screen and shows nothing. */
function Behind() {
  const router = useRouter()
  const online = useOnline()
  useReminderPlan()
  useSharedIn()
  useWidgetSnapshot()
  useDailyActive()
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
      <Stack.Screen name="log/odometer" options={OVER} />
      <Stack.Screen name="scan" options={{ presentation: 'fullScreenModal' }} />
      <Stack.Screen name="settings/pro" options={MADE} />
    </Stack>
  )
}
