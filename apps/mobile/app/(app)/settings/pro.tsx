import { dateOf, yearlySaving } from '@kete/shared'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AppState, useWindowDimensions, View } from 'react-native'
import type { PurchasesPackage } from 'react-native-purchases'
import { useAccount, useCurrentVehicle, useOwnGarage, useSession, useVehicle } from '@/data'
import { sessionGuard } from '@/data/api'
import { PlanTable } from '@/features/pro/PlanTable'
import { TrialTimeline } from '@/features/pro/TrialTimeline'
import { useConfirmPurchase } from '@/features/purchase'
import { track } from '@/lib/analytics'
import { longDate } from '@/lib/dates'
import { openDocument } from '@/lib/documents'
import { reportError } from '@/lib/errors'
import { haptic } from '@/lib/haptics'
import { readFrom, readTried } from '@/lib/pro'
import { buy, canSell, manageSubscription, offers, restore, useWaiting } from '@/lib/purchases'
import { INK, useTheme, YELLOW } from '@/theme'
import {
  Button,
  Dial,
  Loader,
  Notice,
  Press,
  Radio,
  Screen,
  SpinArt,
  Text,
  TopBar,
  useToast,
  VehicleArt,
} from '@/ui'

/** For somebody with no vehicle yet. */
const STOCK = { body: 'hatch', paint: '#FFC21A' } as const
const TURNED = { turn: 34, pitch: 7 }

export default function Pro() {
  const { t } = useTranslation()
  const router = useRouter()
  const params = useLocalSearchParams<Record<string, string>>()
  // What opened it, whatever link arrives while it is open.
  const [from] = useState(() => readFrom(params.from))
  const [current] = useCurrentVehicle()
  const { width } = useWindowDimensions()
  // Their own vehicle, wearing what they were trying when they came from the studio.
  const [tried] = useState(() => readTried(params))
  const dressed = useVehicle(tried?.id ?? '')
  const trying = Boolean(tried && dressed)
  const shown = tried && dressed ? { ...dressed, ...tried.coat } : (current ?? STOCK)
  const toast = useToast()
  const { user } = useSession()
  const confirm = useConfirmPurchase()
  const { data: account } = useAccount()
  const [chosen, setChosen] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  /** The store took the money and the server has not said yes yet. */
  const [unconfirmed, setUnconfirmed] = useState(false)
  const id = user?.id ?? ''
  /** The store is waiting for cash, or for a parent. */
  const waits = useWaiting(id)
  // Closed while the store or the server was answering: there is nothing to go back from.
  const here = useRef(true)
  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
    }
  }, [])
  const plans = useQuery({
    queryKey: ['offers', id],
    queryFn: () => offers(id),
    enabled: canSell && Boolean(user),
    // Prices are the store's to say, and never shown from memory.
    gcTime: 0,
    meta: { persist: false },
  })
  const own = useOwnGarage()
  const known = account?.personalPro ?? own?.pro
  const pro = known ?? false
  // Bought once, or a gift: there is nothing at the store to manage.
  const manageable =
    typeof account?.subscription?.expires_at === 'number' &&
    account.subscription.store !== 'promotional'
  const seen = useRef(false)
  useEffect(() => {
    if (seen.current) return
    seen.current = true
    track('Pro Viewed', { ...(known === undefined ? {} : { pro: known }), from })
  }, [known, from])
  const list = plans.data ?? []
  const pick =
    list.find((p) => p.identifier === chosen) ??
    list.find((p) => p.packageType === 'ANNUAL') ??
    list[0]

  const settle = async (): Promise<boolean> => {
    const on = await confirm()
    setUnconfirmed(!on)
    if (!on) haptic.warn()
    return on
  }
  const celebrate = () => {
    haptic.done()
    toast({ title: t('pro.done'), icon: 'crown-simple-fill' })
    if (here.current) router.back()
  }
  // Back from the store, where it may have been cancelled: the server asks what is true now.
  const managing = useRef(false)
  useEffect(() => {
    const front = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !managing.current) return
      managing.current = false
      void confirm()
    })
    return () => front.remove()
  }, [confirm])
  const askAgain = async () => {
    if (busy) return
    setBusy(true)
    if (await settle()) celebrate()
    setBusy(false)
  }
  const purchase = async () => {
    if (!pick || busy) return
    setBusy(true)
    // The store can take minutes, and somebody else can be signed in by then.
    const still = sessionGuard()
    const about = { plan: pick.packageType, trial_offered: Boolean(pick.trial), from }
    const ended = (outcome: 'done' | 'cancelled' | 'pending' | 'unconfirmed' | 'failed') =>
      track('Purchase Finished', { ...about, outcome })
    track('Purchase Started', about)
    try {
      const bought = await buy(id, pick)
      if (!still()) return
      if (bought !== 'bought') {
        ended(bought)
        return
      }
      const on = await settle()
      if (!still()) return
      ended(on ? 'done' : 'unconfirmed')
      if (on) celebrate()
    } catch (error) {
      reportError(error, { where: 'purchase' })
      if (!still()) return
      ended('failed')
      toast({
        title: t('pro.failed'),
        icon: 'warning-circle-fill',
        action: { title: t('pro.restoreShort'), onPress: () => latest.current?.() },
      })
    } finally {
      setBusy(false)
    }
  }
  const bringBack = async () => {
    if (busy) return
    setBusy(true)
    const still = sessionGuard()
    const ended = (outcome: 'done' | 'nothing' | 'unconfirmed' | 'failed') =>
      track('Purchase Restored', { outcome })
    try {
      const found = await restore(id)
      if (!still()) return
      if (!found) {
        ended('nothing')
        toast({ title: t('pro.nothing') })
        return
      }
      const on = await settle()
      if (!still()) return
      ended(on ? 'done' : 'unconfirmed')
      if (on) toast({ title: t('pro.restored') })
    } catch (error) {
      reportError(error, { where: 'restore' })
      if (!still()) return
      ended('failed')
      toast({ title: t('pro.notRestored'), icon: 'warning-circle-fill' })
    } finally {
      setBusy(false)
    }
  }
  // The message outlives this render, and the screen. Only what is on it now is asked for.
  const latest = useRef<(() => void) | null>(null)
  useEffect(() => {
    latest.current = () => void bringBack()
    return () => {
      latest.current = null
    }
  })
  const dial = Math.min(250, width * 0.6)
  const saving = yearlySaving(
    list.find((p) => p.packageType === 'ANNUAL')?.product,
    list.find((p) => p.packageType === 'MONTHLY')?.product,
  )
  const trial = pick?.trial ?? null
  const running = account?.subscription
  const freeUntil =
    running?.trial && running.expires_at !== null
      ? t(running.renews ? 'trial.untilRenews' : 'trial.until', {
          date: longDate(dateOf(running.expires_at)),
        })
      : null
  const recurring = pick && pick.packageType !== 'LIFETIME'
  const period = pick?.packageType === 'MONTHLY' ? t('pro.perMonthWord') : t('pro.perYearWord')
  return (
    <Screen
      face="malam"
      bar={<TopBar close />}
      hero={
        <View className="items-center gap-2 px-6 pb-6">
          <Dial needle={false} value={1} width={dial}>
            {/* Turned a little when it wears a look, or half of that would not show. */}
            {trying ? (
              <SpinArt
                vehicle={shown}
                // A motorcycle is nearly as tall as it is long.
                width={dial * (dressed?.kind === 'motorcycle' ? 0.74 : 0.92)}
                dark
                shot={TURNED}
              />
            ) : (
              <VehicleArt vehicle={shown} width={dial * 0.8} dark />
            )}
          </Dial>
          <Text variant="title" center accessibilityRole="header" style={{ paddingTop: 8 }}>
            {t(trying && !pro ? 'pro.keepLook' : 'pro.heading')}
          </Text>
        </View>
      }
      footer={
        pro ? (
          manageable ? (
            <Button
              look="quiet"
              title={t('pro.manage')}
              onPress={() => {
                managing.current = true
                void manageSubscription(account?.subscription?.store)
              }}
            />
          ) : undefined
        ) : unconfirmed ? (
          <Button busy={busy} title={t('retry')} onPress={() => void askAgain()} />
        ) : pick ? (
          <>
            <Button
              look="yellow"
              busy={busy}
              title={
                trial
                  ? t('pro.trial', { days: t(trial.unit, { count: trial.count }) })
                  : t('pro.buy')
              }
              onPress={() => void purchase()}
            />
            <Text variant="caption" tone="ink2" center>
              {recurring
                ? trial
                  ? t('pro.after', { price: pick.product.priceString, period })
                  : t('pro.renews')
                : t('pro.once')}
            </Text>
          </>
        ) : undefined
      }
    >
      {pro ? <Notice icon="crown-simple-fill" title={t('pro.active')} detail={freeUntil} /> : null}
      {unconfirmed && !pro ? (
        <Notice
          look="warn"
          icon="warning-fill"
          title={t('pro.unconfirmed')}
          detail={t('pro.unconfirmedDetail')}
        />
      ) : null}
      {waits && !pro && !unconfirmed ? (
        <Notice icon="info-fill" title={t('pro.pending')} detail={t('pro.pendingDetail')} />
      ) : null}
      {pro || unconfirmed ? null : list.length ? (
        <View className="gap-2.5" accessibilityRole="radiogroup">
          {list.map((p) => (
            <Plan
              key={p.identifier}
              item={p}
              saving={p.packageType === 'ANNUAL' ? saving : null}
              on={p.identifier === pick?.identifier}
              onPress={() => setChosen(p.identifier)}
            />
          ))}
        </View>
      ) : plans.isLoading ? (
        <View className="py-6">
          <Loader label={t('loading')} />
        </View>
      ) : (
        <Notice
          icon="info-fill"
          title={t('pro.unavailable')}
          detail={t('pro.unavailableDetail')}
          end={
            canSell ? (
              <Button
                size="sm"
                busy={plans.isFetching}
                title={t('retry')}
                onPress={() => void plans.refetch()}
              />
            ) : undefined
          }
        />
      )}
      {pick && trial && !pro && !unconfirmed ? (
        <TrialTimeline trial={trial} price={pick.product.priceString} />
      ) : null}
      <PlanTable />
      <View className="flex-row flex-wrap justify-center gap-x-5 gap-y-2 pt-1">
        {canSell && !pro && !unconfirmed ? (
          <Small title={t('pro.restore')} disabled={busy} onPress={() => void bringBack()} />
        ) : null}
        <Small title={t('settings.terms')} onPress={() => openDocument('terms')} />
        <Small title={t('settings.privacy')} onPress={() => openDocument('privacy')} />
      </View>
    </Screen>
  )
}

const Small = ({
  title,
  onPress,
  disabled,
}: {
  title: string
  onPress: () => void
  disabled?: boolean
}) => (
  <Press onPress={onPress} disabled={disabled} hitSlop={10}>
    <Text variant="small" tone="ink2">
      {title}
    </Text>
  </Press>
)

function Plan({
  item,
  saving,
  on,
  onPress,
}: {
  item: PurchasesPackage
  /** Percent less than paying by the month for a year. */
  saving: number | null
  on: boolean
  onPress: () => void
}) {
  const { t } = useTranslation()
  const { color } = useTheme()
  const { product } = item
  const title =
    item.packageType === 'ANNUAL'
      ? t('pro.yearly')
      : item.packageType === 'MONTHLY'
        ? t('pro.monthly')
        : item.packageType === 'LIFETIME'
          ? t('pro.lifetime')
          : product.title
  const monthly =
    item.packageType === 'ANNUAL' && product.pricePerMonthString
      ? t('pro.perMonth', { price: product.pricePerMonthString })
      : null
  return (
    <Press
      feel="tick"
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={[
        title,
        product.priceString,
        monthly,
        saving && t('pro.saves', { n: saving }),
      ]
        .filter(Boolean)
        .join(', ')}
      className="min-h-[68px] flex-row items-center gap-3.5 rounded-card px-4 py-3"
      style={{
        backgroundColor: color.card,
        borderWidth: 2.5,
        borderColor: on ? color.ink : 'transparent',
      }}
    >
      <Radio on={on} />
      <View className="min-w-0 flex-1">
        <View className="flex-row flex-wrap items-center gap-x-2 gap-y-1">
          <Text variant="label">{title}</Text>
          {saving ? (
            <View
              className="justify-center rounded-full px-2 py-0.5"
              style={{ minHeight: 22, backgroundColor: YELLOW }}
            >
              <Text variant="caption" color={INK} maxFontSizeMultiplier={1.15}>
                {t('pro.saves', { n: saving })}
              </Text>
            </View>
          ) : null}
        </View>
        {monthly ? (
          <Text variant="support" tone="ink2">
            {monthly}
          </Text>
        ) : null}
      </View>
      <Text variant="label">{product.priceString}</Text>
    </Press>
  )
}
