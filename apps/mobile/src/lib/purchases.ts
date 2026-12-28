import { Platform } from 'react-native'
import type { CustomerInfo, PurchasesPackage } from 'react-native-purchases'
import { env } from './env'
import { reportError } from './errors'

/**
 * RevenueCat, loaded only when something asks about Kete Pro.
 *
 * The app never decides by itself that somebody has Pro. It tells the server a
 * purchase was made, and believes what the server answers.
 */
export const ENTITLEMENT = 'pro'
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

export async function offers(userId: string): Promise<PurchasesPackage[]> {
  const { current } = await (await sdk(userId)).getOfferings()
  return current?.availablePackages ?? []
}

const active = (info: CustomerInfo) => Boolean(info.entitlements.active[ENTITLEMENT])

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
