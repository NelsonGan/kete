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

export interface Offer extends PurchasesPackage {
  /** Days free before the first payment, when this driver would really get them. */
  trialDays: number | null
}

const DAYS: Record<string, number> = { DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 }

/** The App Store names a trial to everybody. Google only to somebody it will give one. */
export function trialDays({ product }: PurchasesPackage, eligible: boolean): number | null {
  const intro = product.introPrice
  if (eligible && intro && intro.price === 0)
    return intro.periodNumberOfUnits * (DAYS[intro.periodUnit] ?? 1) * intro.cycles
  const free = product.defaultOption?.freePhase?.billingPeriod
  return free ? free.value * (DAYS[free.unit] ?? 1) : null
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
    trialDays: trialDays(
      p,
      can?.[p.product.identifier]?.status ===
        Purchases.INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_ELIGIBLE,
    ),
  }))
}

const active = (info: CustomerInfo) => Boolean(info.entitlements.active[ENTITLEMENT])

/** Where a subscription is changed or cancelled. Only the store can do either. */
export const manageSubscription = () =>
  Linking.openURL(
    Platform.OS === 'ios'
      ? 'https://apps.apple.com/account/subscriptions'
      : 'https://play.google.com/store/account/subscriptions',
  )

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
