import { Linking, Platform } from 'react-native'
import type { CustomerInfo, PurchasesPackage } from 'react-native-purchases'
import { env } from './env'
import { reportError } from './errors'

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

function sdk(userId: string): Promise<Sdk> {
  if (!key) return Promise.reject(new Error('purchases_unavailable'))
  ready ??= import('react-native-purchases').then(({ default: Purchases }) => {
    Purchases.configure({ apiKey: key, appUserID: userId })
    signedInAs = userId
    return Purchases
  })
  return ready.then(async (Purchases) => {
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

/** `null` when the driver closed the store's sheet, which is not a failure. */
export async function buy(userId: string, item: PurchasesPackage): Promise<boolean | null> {
  try {
    const { customerInfo } = await (await sdk(userId)).purchasePackage(item)
    return active(customerInfo)
  } catch (error) {
    if ((error as { userCancelled?: boolean | null }).userCancelled) return null
    throw error
  }
}

export const restore = async (userId: string): Promise<boolean> =>
  active(await (await sdk(userId)).restorePurchases())

export async function forgetBuyer(): Promise<void> {
  if (!ready) return
  try {
    await (await ready).logOut()
    signedInAs = null
  } catch (error) {
    reportError(error, { where: 'purchases log out' })
  }
}
