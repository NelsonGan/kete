/**
 * Car loans.
 *
 * Malaysian hire purchase was sold on a flat rate for decades: interest on the
 * whole amount for the whole term, however much had been paid off. A reducing
 * balance loan at the same printed percentage costs roughly half. People still
 * quote both, so the calculator takes either and always shows the other.
 */
export interface LoanResult {
  borrowedSen: number
  months: number
  monthlySen: number
  interestSen: number
  totalSen: number
  flatRate: number
  effectiveRate: number
}

export type RateKind = 'flat' | 'effective'

function monthlyPayment(principal: number, annualPercent: number, months: number): number {
  const rate = annualPercent / 100 / 12
  if (rate === 0) return principal / months
  return (principal * rate) / (1 - (1 + rate) ** -months)
}

/** The reducing-balance rate that gives the same instalment as a flat rate. */
export function effectiveFromFlat(flatPercent: number, months: number): number {
  if (flatPercent <= 0 || months <= 0) return 0
  const target = (1 + (flatPercent / 100) * (months / 12)) / months
  let low = 0
  let high = 100
  for (let i = 0; i < 60; i += 1) {
    const middle = (low + high) / 2
    if (monthlyPayment(1, middle, months) < target) low = middle
    else high = middle
  }
  return (low + high) / 2
}

export function flatFromEffective(effectivePercent: number, months: number): number {
  if (effectivePercent <= 0 || months <= 0) return 0
  const paid = monthlyPayment(1, effectivePercent, months) * months
  return ((paid - 1) / (months / 12)) * 100
}

export function loan(input: {
  priceSen: number
  depositSen: number
  rate: number
  kind: RateKind
  months: number
}): LoanResult {
  const borrowed = Math.max(0, input.priceSen - input.depositSen)
  const effective =
    input.kind === 'effective' ? input.rate : effectiveFromFlat(input.rate, input.months)
  const flat = input.kind === 'flat' ? input.rate : flatFromEffective(input.rate, input.months)
  const monthly =
    input.kind === 'flat'
      ? (borrowed * (1 + (input.rate / 100) * (input.months / 12))) / input.months
      : monthlyPayment(borrowed, input.rate, input.months)
  const total = monthly * input.months
  return {
    borrowedSen: borrowed,
    months: input.months,
    monthlySen: Math.round(monthly),
    interestSen: Math.round(total - borrowed),
    totalSen: Math.round(total),
    flatRate: flat,
    effectiveRate: effective,
  }
}

/** What is still owed after some instalments, on a reducing balance. */
export function balanceAfter(result: LoanResult, paidMonths: number): number {
  const rate = result.effectiveRate / 100 / 12
  const left = Math.max(0, result.months - paidMonths)
  if (left === 0) return 0
  if (rate === 0) return Math.round((result.borrowedSen / result.months) * left)
  return Math.round((result.monthlySen * (1 - (1 + rate) ** -left)) / rate)
}

/** The most a car can cost for a monthly budget. */
export function affordable(input: {
  monthlySen: number
  depositSen: number
  rate: number
  kind: RateKind
  months: number
}): number {
  const perUnit =
    input.kind === 'flat'
      ? (1 + (input.rate / 100) * (input.months / 12)) / input.months
      : monthlyPayment(1, input.rate, input.months)
  return Math.round(input.monthlySen / perUnit) + input.depositSen
}
