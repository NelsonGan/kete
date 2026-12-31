import { FREE, formatKm, GARAGE_SEATS, PRO, WIDGETS } from '@kete/shared'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import type { PurchasesPackage } from 'react-native-purchases'
import { useAccount, useOwnGarage, useSession } from '@/data'
import { sessionGuard } from '@/data/api'
import { useConfirmPurchase } from '@/features/purchase'
import { track } from '@/lib/analytics'
import { openDocument } from '@/lib/documents'
import { reportError } from '@/lib/errors'
import { haptic } from '@/lib/haptics'
import { readFrom } from '@/lib/pro'
import { buy, canSell, manageSubscription, offers, restore, useWaiting } from '@/lib/purchases'
import { useTheme } from '@/theme'
import {
  Button,
  Card,
  Dial,
  Icon,
  type IconName,
  Loader,
  Notice,
  Press,
  Radio,
  Row,
  Rows,
  Screen,
  Text,
  Tile,
  TopBar,
  useToast,
  VehicleArt,
} from '@/ui'

export default function Pro() {
  const { t } = useTranslation()
  const router = useRouter()
  const params = useLocalSearchParams<{ from?: string }>()
  // What opened it, whatever link arrives while it is open.
  const [from] = useState(() => readFrom(params.from))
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
  const features: { icon: IconName; title: string; detail: string }[] = [
    {
      icon: 'scan-fill',
      title: t('pro.scans'),
      detail: t('pro.scansDetail', {
        count: FREE.scansPerMonth,
        most: formatKm(PRO.scansPerMonth),
      }),
    },
    {
      icon: 'garage-fill',
      title: t('pro.vehicles'),
      detail: t('pro.vehiclesDetail', { count: FREE.vehicles }),
    },
    {
      icon: 'users-fill',
      title: t('pro.family'),
      detail: t('pro.familyDetail', { count: GARAGE_SEATS }),
    },
    {
      icon: 'squares-four-fill',
      title: t('widgets.title'),
      detail: t('pro.widgetsDetail', { n: WIDGETS.length }),
    },
    {
      icon: 'paint-brush-broad-fill',
      title: t('pro.studio'),
      detail: t('pro.studioDetail'),
    },
    { icon: 'export-bold', title: t('pro.export'), detail: t('pro.exportDetail') },
  ]
  const trial = pick?.trial ?? null
  const recurring = pick && pick.packageType !== 'LIFETIME'
  const period = pick?.packageType === 'MONTHLY' ? t('pro.perMonthWord') : t('pro.perYearWord')
  return (
    <Screen
      face="malam"
      bar={<TopBar close />}
      hero={
        <View className="items-center gap-2 px-6 pb-8">
          <Dial needle={false} value={1} width={250}>
            <VehicleArt vehicle={{ body: 'hatch', paint: '#FFC21A' }} width={200} dark />
          </Dial>
          <Text variant="title" center accessibilityRole="header" style={{ paddingTop: 12 }}>
            {t('pro.heading')}
          </Text>
        </View>
      }
      footer={
        pro ? (
          manageable ? (
            <Button
              look="quiet"
              title={t('pro.manage')}
              onPress={() => void manageSubscription(account?.subscription?.store)}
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
      {pro ? <Notice icon="crown-simple-fill" title={t('pro.active')} /> : null}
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
      <Card className="py-1.5">
        <Rows>
          {features.map((f) => (
            <Row
              key={f.title}
              start={<Tile icon={f.icon} />}
              title={f.title}
              detail={f.detail}
              titleLines={2}
            />
          ))}
        </Rows>
      </Card>
      {pro || unconfirmed ? null : list.length ? (
        <View className="gap-2.5" accessibilityRole="radiogroup">
          {list.map((p) => (
            <Plan
              key={p.identifier}
              item={p}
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

function Plan({ item, on, onPress }: { item: PurchasesPackage; on: boolean; onPress: () => void }) {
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
  return (
    <Press
      feel="tick"
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${title}, ${product.priceString}`}
      className="min-h-[68px] flex-row items-center gap-3.5 rounded-card px-4 py-3"
      style={{
        backgroundColor: color.card,
        borderWidth: 2.5,
        borderColor: on ? color.ink : 'transparent',
      }}
    >
      <Radio on={on} />
      <View className="flex-1">
        <Text variant="label">{title}</Text>
        {item.packageType === 'ANNUAL' && product.pricePerMonthString ? (
          <Text variant="support" tone="ink2">
            {t('pro.perMonth', { price: product.pricePerMonthString })}
          </Text>
        ) : null}
      </View>
      <Text variant="label">{product.priceString}</Text>
      {on ? <Icon name="check-circle-fill" size={22} /> : null}
    </Press>
  )
}
