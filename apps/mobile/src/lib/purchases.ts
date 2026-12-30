import { Linking, Platform } from 'react-native'
import type { CustomerInfo, PurchasesPackage } from 'react-native-purchases'
import { env } from './env'
import { reportError } from './errors'
import { loadPurchases } from './purchases-sdk'
import { createJsonStore } from './store'

/**
 * RevenueCat, loaded only when something asks about Kete Pro.
 *
 * The app never decides by itself that somebody has Pro. It tells the server a
 * purchase was made, and believes what the server answers.
 */
const ENTITLEMENT = 'pro'
const key = Platform.OS === 'ios' ? env.revenueCatIosKey : env.revenueCatAndroidKey
export const canSell = key !== null

type Sdk = typeof import('react-native-purchases').default
let ready: Promise<Sdk> | null = null
let signedInAs: string | null = null
/** The last account signing out of RevenueCat, which the next one waits for. */
let leaving: Promise<void> = Promise.resolve()

function sdk(userId: string): Promise<Sdk> {
  if (!key) return Promise.reject(new Error('purchases_unavailable'))
  ready ??= loadPurchases().then((Purchases) => {
    Purchases.configure({ apiKey: key, appUserID: userId })
    signedInAs = userId
    return Purchases
  })
  // Kept, one failure would be the answer until the app was next opened.
  ready.catch(() => {
    ready = null
  })
  return ready.then(async (Purchases) => {
    await leaving
    if (signedInAs !== userId) {
      await Purchases.logIn(userId)
      signedInAs = userId
    }
    return Purchases
  })
}

/** As the store counts it: a month is a month, not thirty days. */
export interface Trial {
  unit: 'days' | 'months'
  count: number
}
export interface Offer extends PurchasesPackage {
  /** What is free before the first payment, when this driver would really get it. */
  trial: Trial | null
}

const UNITS: Record<string, Trial> = {
  DAY: { unit: 'days', count: 1 },
  WEEK: { unit: 'days', count: 7 },
  MONTH: { unit: 'months', count: 1 },
  YEAR: { unit: 'months', count: 12 },
}
const lasting = (unit: string, count: number): Trial | null => {
  const one = UNITS[unit]
  return one ? { ...one, count: one.count * count } : null
}

/** The App Store names a trial to everybody. Google only to somebody it will give one. */
export function trialOf({ product }: PurchasesPackage, eligible: boolean): Trial | null {
  const intro = product.introPrice
  if (eligible && intro && intro.price === 0)
    return lasting(intro.periodUnit, intro.periodNumberOfUnits * intro.cycles)
  const free = product.defaultOption?.freePhase?.billingPeriod
  return free ? lasting(free.unit, free.value) : null
}

export async function offers(userId: string): Promise<Offer[]> {
  const Purchases = await sdk(userId)
  const list = (await Purchases.getOfferings()).current?.availablePackages ?? []
  const withTrial = list.filter((p) => p.product.introPrice?.price === 0)
  // Unknown counts as no: a trial that is promised and not given is a charge nobody expected.
  const can =
    Platform.OS === 'ios' && withTrial.length
      ? await Purchases.checkTrialOrIntroductoryPriceEligibility(
          withTrial.map((p) => p.product.identifier),
        ).catch(() => null)
      : null
  return list.map((p) => ({
    ...p,
    trial: trialOf(
      p,
      can?.[p.product.identifier]?.status ===
        Purchases.INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_ELIGIBLE,
    ),
  }))
}

const active = (info: CustomerInfo) => Boolean(info.entitlements.active[ENTITLEMENT])

/** Where a subscription is changed or cancelled: the store it was bought from, whatever this phone is. */
export function manageSubscription(store?: string | null) {
  const google = store === 'play_store' || (store !== 'app_store' && Platform.OS === 'android')
  return Linking.openURL(
    google
      ? 'https://play.google.com/store/account/subscriptions'
      : 'https://apps.apple.com/account/subscriptions',
  )
}

interface Waiting {
  userId: string
  at: number
}
const waiting = createJsonStore<Waiting | null>('kete-purchase', (v) =>
  v && typeof v === 'object' && 'userId' in v ? (v as Waiting) : null,
)
const WAITING = 'waiting'
/** The stores give up on a payment sooner than this. */
const WAIT_MS = 14 * 86_400_000
const waitsFor = (row: Waiting | null, userId: string) =>
  row?.userId === userId && Date.now() - row.at < WAIT_MS

/** Whether this driver asked to buy and the store is still waiting to be paid or told yes. */
export const useWaiting = (userId: string): boolean => waitsFor(waiting.useValue(WAITING), userId)
export const stopWaiting = (): void => waiting.remove(WAITING)

/**
 * Says when a purchase that was waiting goes through. RevenueCat only hears of it from
 * the SDK, which is otherwise not loaded until the Pro screen opens. Returns how to stop.
 */
export function whenPaid(userId: string, paid: () => void): () => void {
  let live = true
  let stop: (() => void) | null = null
  void sdk(userId)
    .then(async (Purchases) => {
      if (!live) return
      const heard = (info: CustomerInfo) => {
        if (live && active(info)) paid()
      }
      Purchases.addCustomerInfoUpdateListener(heard)
      stop = () => void Purchases.removeCustomerInfoUpdateListener(heard)
      heard(await Purchases.getCustomerInfo())
    })
    // No signal, most likely. It is asked again the next time the app opens.
    .catch(() => undefined)
  return () => {
    live = false
    stop?.()
  }
}

/** RevenueCat's PAYMENT_PENDING_ERROR, written out because the SDK is only loaded when asked for. */
const PAYMENT_PENDING = '20'

/**
 * Closing the store's sheet is not a failure. Nor is a payment still to be made or
 * approved: cash at a shop for Google Play, a parent's yes for Apple.
 */
export function endedWithout(error: unknown): 'cancelled' | 'pending' | null {
  if (typeof error !== 'object' || error === null) return null
  const { userCancelled, code } = error as { userCancelled?: boolean | null; code?: string }
  if (userCancelled) return 'cancelled'
  return code === PAYMENT_PENDING ? 'pending' : null
}

export async function buy(
  userId: string,
  item: PurchasesPackage,
): Promise<'bought' | 'cancelled' | 'pending'> {
  const Purchases = await sdk(userId)
  try {
    await Purchases.purchasePackage(item)
    // Signed out while the store's sheet was up. What was bought is theirs when they are back.
    if (signedInAs !== userId) return 'cancelled'
    stopWaiting()
    return 'bought'
  } catch (error) {
    if (signedInAs !== userId) return 'cancelled'
    const ended = endedWithout(error)
    if (ended === 'pending') waiting.set(WAITING, { userId, at: Date.now() })
    if (ended) return ended
    throw error
  }
}

export const restore = async (userId: string): Promise<boolean> =>
  active(await (await sdk(userId)).restorePurchases())

export async function forgetBuyer(): Promise<void> {
  stopWaiting()
  if (!ready) return
  signedInAs = null
  leaving = ready
    .then((Purchases) => Purchases.logOut())
    .then(
      () => undefined,
      (error) => reportError(error, { where: 'purchases log out' }),
    )
    .then(() => {
      signedInAs = null
    })
  await leaving
}
