import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  claimants,
  claimMonth,
  claimRate,
  costsBetween,
  monthRange,
  newId,
  tripClaim,
  type WorkTrip,
} from '../src/index.ts'
import { at, entry, myvi, P } from './helpers.ts'

const work = (date: string, km: number, rate_sen: number | null, extras_sen = 0) =>
  entry('work', at(date), {
    from: 'Bangsar',
    to: 'Shah Alam',
    km,
    rate_sen,
    extras_sen,
  }) as WorkTrip

test('a claim is distance at the rate it was logged at, and tolls at cost', () => {
  const trips = [
    work('2026-12-20', 60, 80, 460),
    work('2026-12-03', 42, 70),
    work('2026-11-30', 90, 70),
  ]
  const claim = claimMonth(trips, '2026-12')
  assert.deepEqual(
    [claim.km, claim.mileageSen, claim.extrasSen, claim.totalSen],
    [102, 60 * 80 + 42 * 70, 460, 8_200],
  )
  assert.deepEqual(
    claim.trips.map((t) => t.detail.km),
    [42, 60],
  )
  assert.equal(tripClaim(work('2026-12-01', 10, null, 300)).totalSen, 300)
})

test('two people share a car and each claims their own trips', () => {
  const other = newId(9)
  const by = (trip: WorkTrip, person_id: string | null): WorkTrip => ({ ...trip, person_id })
  const trips = [
    by(work('2026-12-03', 10, 100), P),
    by(work('2026-12-04', 20, 100), other),
    by(work('2026-12-05', 40, 100), null),
    // Somebody since removed from the garage.
    by(work('2026-12-06', 80, 100), newId(10)),
    by(work('2026-11-06', 500, 100), other),
  ]
  const drivers = { all: [other, P], usual: P }
  const km = (who: string) => claimMonth(trips, '2026-12', { ...drivers, who }).km
  assert.deepEqual([km(P), km(other)], [130, 20])
  assert.deepEqual(claimants(trips, '2026-12', drivers), [other, P])
  assert.deepEqual(claimants(trips, '2026-11', drivers), [other])
})

test('a work trip is not a cost of its own', () => {
  assert.equal(
    costsBetween([work('2026-12-20', 60, 80, 460)], ...monthRange('2026-12')).totalSen,
    0,
  )
})

test('the rate starts at the vehicle’s own, then the last one used', () => {
  assert.equal(claimRate({ ...myvi, claim_sen: 85 }, [work('2026-12-01', 1, 70)]), 85)
  assert.equal(claimRate(myvi, [work('2026-12-01', 1, 70), work('2026-12-09', 1, 80)]), 80)
  assert.equal(claimRate(myvi, []), null)
})
