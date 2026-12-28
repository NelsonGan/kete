import type { Reading } from './odometer.ts'
import { DAY_MS } from './time.ts'

/**
 * Questions worth asking before a slip of the thumb ruins an average.
 *
 * None of these stop anybody. Each one says what looks wrong in the driver's
 * own terms and offers the number they most likely meant.
 */

export type FillCheck = { kind: 'too_much'; tanks: number; suggestSen: number | null } | null

/** RM600 into a 36 L tank is a missing decimal point. */
export function checkFill(litresMl: number, amountSen: number, tankMl: number | null): FillCheck {
  if (!tankMl || litresMl <= tankMl * 1.2) return null
  const tanks = Math.round(litresMl / tankMl)
  const tenth = Math.round(amountSen / 10)
  const plausible = litresMl / 10 <= tankMl * 1.05 && tenth >= 100
  return { kind: 'too_much', tanks: Math.max(2, tanks), suggestSen: plausible ? tenth : null }
}

export type OdometerCheck =
  | { kind: 'backwards'; lastKm: number; suggestKm: number | null }
  | { kind: 'jump'; km: number; days: number }
  | null

/** A dropped or doubled digit is the usual cause, so try putting it right. */
function repairDigits(typed: number, expected: number): number | null {
  const text = String(typed)
  const candidates = new Set<number>()
  for (let i = 0; i <= text.length; i += 1) {
    for (let digit = 0; digit <= 9; digit += 1) {
      candidates.add(Number(text.slice(0, i) + digit + text.slice(i)))
    }
  }
  for (let i = 0; i < text.length; i += 1)
    candidates.add(Number(text.slice(0, i) + text.slice(i + 1)))
  let best: number | null = null
  for (const candidate of candidates) {
    if (Math.abs(candidate - expected) > Math.max(300, expected * 0.02)) continue
    if (best === null || Math.abs(candidate - expected) < Math.abs(best - expected))
      best = candidate
  }
  return best
}

export function checkOdometer(
  km: number,
  at: number,
  readings: readonly Reading[],
  expectedKm: number,
): OdometerCheck {
  const before = readings.findLast((r) => r.at <= at)
  if (before && km < before.km) {
    const suggestion = repairDigits(km, expectedKm)
    return {
      kind: 'backwards',
      lastKm: before.km,
      suggestKm: suggestion !== null && suggestion >= before.km ? suggestion : null,
    }
  }
  const after = readings.find((r) => r.at > at)
  if (after && km > after.km) {
    return { kind: 'backwards', lastKm: after.km, suggestKm: repairDigits(km, expectedKm) }
  }
  if (before) {
    const days = Math.max(1, Math.round((at - before.at) / DAY_MS))
    const jump = km - before.km
    if (jump > 1_500 && jump > days * 700) return { kind: 'jump', km: jump, days }
  }
  return null
}

/** Whether the three rows of a pump display agree: litres times price is the total. */
export function pumpAddsUp(amountSen: number, litresMl: number, priceSen: number): boolean {
  const expected = (litresMl / 1000) * priceSen
  // Pumps round the total to a sen and the volume to a hundredth of a litre, so
  // a sen of rounding on each is honest. Anything past 1% was misread.
  return Math.abs(expected - amountSen) <= Math.max(3, amountSen * 0.01)
}
