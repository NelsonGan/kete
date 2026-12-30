import type { PurchasesPackage } from 'react-native-purchases'
import { buy, endedWithout, forgetBuyer, trialOf, whenPaid } from '../purchases'

jest.mock('../errors', () => ({ reportError: jest.fn() }))
jest.mock('../env', () => ({ env: { revenueCatIosKey: 'appl_test' } }))
const mockSdk = {
  configure: jest.fn(),
  logIn: jest.fn(async () => undefined),
  logOut: jest.fn(async () => undefined),
  purchasePackage: jest.fn(),
  getCustomerInfo: jest.fn(),
  addCustomerInfoUpdateListener: jest.fn(),
  removeCustomerInfoUpdateListener: jest.fn(),
}
jest.mock('../purchases-sdk', () => ({ loadPurchases: async () => mockSdk }))
const mockKept = new Map<string, unknown>()
jest.mock('../store', () => ({
  createJsonStore: () => ({
    get: (key: string) => mockKept.get(key) ?? null,
    set: (key: string, value: unknown) => mockKept.set(key, value),
    remove: (key: string) => mockKept.delete(key),
  }),
}))

const offer = (product: object) => ({ product }) as unknown as PurchasesPackage
const week = { price: 0, periodNumberOfUnits: 1, periodUnit: 'WEEK', cycles: 1 }

test('an App Store trial is named only to somebody who can have it', () => {
  expect(trialOf(offer({ introPrice: week }), true)).toEqual({ unit: 'days', count: 7 })
  expect(trialOf(offer({ introPrice: week }), false)).toBeNull()
  expect(trialOf(offer({ introPrice: { ...week, price: 5 } }), true)).toBeNull()
})

test('Google only sends a trial it will give', () => {
  const defaultOption = { freePhase: { billingPeriod: { value: 1, unit: 'MONTH' } } }
  expect(trialOf(offer({ introPrice: null, defaultOption }), false)).toEqual({
    unit: 'months',
    count: 1,
  })
  expect(trialOf(offer({ introPrice: null, defaultOption: null }), true)).toBeNull()
})

test('closing the sheet or paying later is not a failure', () => {
  expect(endedWithout({ code: '1', userCancelled: true })).toBe('cancelled')
  expect(endedWithout({ code: '20', userCancelled: false })).toBe('pending')
  expect(endedWithout({ code: '2', userCancelled: false })).toBeNull()
  expect(endedWithout(undefined)).toBeNull()
})

test('a payment still to be made is remembered until it is bought', async () => {
  mockSdk.purchasePackage.mockRejectedValueOnce({ code: '20', userCancelled: false })
  await expect(buy('aina', offer({}))).resolves.toBe('pending')
  expect(mockKept.get('waiting')).toMatchObject({ userId: 'aina' })
  mockSdk.purchasePackage.mockResolvedValueOnce({})
  await expect(buy('aina', offer({}))).resolves.toBe('bought')
  expect(mockKept.size).toBe(0)
})

test('a store that fails is an error, and nothing is remembered', async () => {
  mockSdk.purchasePackage.mockRejectedValueOnce({ code: '2', userCancelled: false })
  await expect(buy('aina', offer({}))).rejects.toMatchObject({ code: '2' })
  expect(mockKept.size).toBe(0)
})

test('a payment made later is heard, and only once it is for Pro', async () => {
  mockSdk.getCustomerInfo.mockResolvedValueOnce({ entitlements: { active: {} } })
  const paid = jest.fn()
  const stop = whenPaid('aina', paid)
  await new Promise((done) => setTimeout(done, 0))
  expect(paid).not.toHaveBeenCalled()
  const heard = mockSdk.addCustomerInfoUpdateListener.mock.calls[0][0]
  heard({ entitlements: { active: { pro: {} } } })
  expect(paid).toHaveBeenCalledTimes(1)
  stop()
  expect(mockSdk.removeCustomerInfoUpdateListener).toHaveBeenCalledWith(heard)
})

test('signing out while the store is open leaves nothing behind', async () => {
  let refuse: (error: unknown) => void = () => undefined
  mockSdk.purchasePackage.mockReturnValueOnce(
    new Promise((_, reject) => {
      refuse = reject
    }),
  )
  const buying = buy('aina', offer({}))
  await new Promise((done) => setTimeout(done, 0))
  await forgetBuyer()
  refuse({ code: '20', userCancelled: false })
  await expect(buying).resolves.toBe('cancelled')
  expect(mockKept.size).toBe(0)
})

test('the next account waits for the last one to sign out', async () => {
  const order: string[] = []
  mockSdk.logOut.mockImplementationOnce(async () => {
    await new Promise((done) => setTimeout(done, 5))
    order.push('out')
  })
  mockSdk.logIn.mockImplementationOnce(async () => void order.push('in'))
  mockSdk.purchasePackage.mockResolvedValueOnce({})
  void forgetBuyer()
  await buy('faiz', offer({}))
  expect(order).toEqual(['out', 'in'])
})
