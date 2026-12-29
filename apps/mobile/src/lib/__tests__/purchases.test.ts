import type { PurchasesPackage } from 'react-native-purchases'
import { trialOf } from '../purchases'

jest.mock('../errors', () => ({ reportError: jest.fn() }))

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
