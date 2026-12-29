import type { PurchasesPackage } from 'react-native-purchases'
import { trialDays } from '../purchases'

jest.mock('../errors', () => ({ reportError: jest.fn() }))

const offer = (product: object) => ({ product }) as unknown as PurchasesPackage
const week = { price: 0, periodNumberOfUnits: 1, periodUnit: 'WEEK', cycles: 1 }

test('an App Store trial is named only to somebody who can have it', () => {
  expect(trialDays(offer({ introPrice: week }), true)).toBe(7)
  expect(trialDays(offer({ introPrice: week }), false)).toBeNull()
  expect(trialDays(offer({ introPrice: { ...week, price: 5 } }), true)).toBeNull()
})

test('Google only sends a trial it will give', () => {
  const defaultOption = { freePhase: { billingPeriod: { value: 14, unit: 'DAY' } } }
  expect(trialDays(offer({ introPrice: null, defaultOption }), false)).toBe(14)
  expect(trialDays(offer({ introPrice: null, defaultOption: null }), true)).toBeNull()
})
