import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  averageKmPerL,
  bestTank,
  checkFill,
  checkOdometer,
  dailyKm,
  distanceBetween,
  estimatesOf,
  goodTanks,
  monthlyUse,
  odometerAt,
  tankLevel,
  tanksOf,
  trustedReadings,
} from '../src/index.ts'
import { at, fill, myvi } from './helpers.ts'

const car = { kind: 'car', tankMl: 36_000 } as const
const near = (actual: number | null | undefined, expected: number, within = 0.05) =>
  assert.ok(
    actual != null && Math.abs(actual - expected) <= within,
    `${actual} is not within ${within} of ${expected}`,
  )

test('full to full: 468 km on 30.15 L is 15.5 km/L', () => {
  const tanks = tanksOf([fill('2026-12-23', 58_162, 31.16), fill('2026-12-28', 58_630, 30.15)], car)
  assert.equal(tanks.length, 1)
  assert.equal(tanks[0]?.km, 468)
  near(tanks[0]?.kmPerL, 15.5)
})

test('partial fills add up to the next full tank', () => {
  const tanks = tanksOf(
    [
      fill('2026-12-01', 50_000, 30),
      fill('2026-12-05', 50_200, 10, { full: false }),
      fill('2026-12-09', 50_450, 20),
    ],
    car,
  )
  assert.equal(tanks.length, 1)
  assert.equal(tanks[0]?.litresMl, 30_000)
  near(tanks[0]?.kmPerL, 15)
})

test('a full tank with no reading carries on to the next one', () => {
  const tanks = tanksOf(
    [fill('2026-12-01', 50_000, 30), fill('2026-12-08', null, 30), fill('2026-12-15', 50_900, 30)],
    car,
  )
  assert.equal(tanks.length, 1)
  near(tanks[0]?.kmPerL, 15)
})

test('an odometer the app guessed never decides fuel use', () => {
  const tanks = tanksOf(
    [
      fill('2026-12-01', 50_000, 30),
      fill('2026-12-08', 50_999, 30, { guess: true }),
      fill('2026-12-15', 50_900, 30),
    ],
    car,
  )
  assert.equal(tanks.length, 1)
  near(tanks[0]?.kmPerL, 15)
})

test('saying a fill was missed starts again from there', () => {
  const tanks = tanksOf(
    [
      fill('2026-12-01', 50_000, 30),
      fill('2026-12-15', 50_900, 30, { missed: true }),
      fill('2026-12-22', 51_350, 30),
    ],
    car,
  )
  assert.equal(tanks.length, 1)
  assert.equal(tanks[0]?.fromKm, 50_900)
})

test('a forgotten fill is noticed and left out of the average', () => {
  const entries = [
    fill('2026-11-01', 50_000, 30),
    fill('2026-11-08', 50_450, 30),
    fill('2026-11-15', 50_900, 30),
    fill('2026-11-22', 51_350, 30),
    // The next fill was never logged, so this one looks like 30 km/L.
    fill('2026-12-06', 52_250, 30),
    fill('2026-12-13', 52_700, 30),
  ]
  const tanks = tanksOf(entries, car)
  assert.deepEqual(
    tanks.map((t) => t.suspect),
    [null, null, null, 'missed_fill', null],
  )
  near(averageKmPerL(tanks), 15)
  assert.equal(goodTanks(tanks).length, 4)
})

test('a good highway run is a record, not a mistake', () => {
  const tanks = tanksOf(
    [
      fill('2026-11-01', 50_000, 30),
      fill('2026-11-08', 50_450, 30),
      fill('2026-11-15', 50_900, 30),
      fill('2026-11-22', 51_350, 30),
      fill('2026-12-01', 51_863, 30),
    ],
    car,
  )
  const best = bestTank(tanks)
  near(best?.kmPerL, 17.1)
  assert.equal(best?.suspect, null)
})

test('a mistyped odometer is skipped without losing the fuel', () => {
  const tanks = tanksOf(
    [
      fill('2026-12-01', 50_000, 30),
      fill('2026-12-08', 5_045, 30), // meant 50,450
      fill('2026-12-15', 50_900, 30),
    ],
    car,
  )
  assert.equal(tanks.length, 1)
  near(tanks[0]?.kmPerL, 15)
})

test('monthly use weighs by litres', () => {
  const use = monthlyUse(
    tanksOf(
      [
        fill('2026-11-01', 50_000, 30),
        fill('2026-11-10', 50_450, 30),
        fill('2026-12-05', 50_610, 10),
        fill('2026-12-20', 51_110, 30),
      ],
      car,
    ),
  )
  assert.deepEqual(
    use.map((u) => u.month),
    ['2026-11', '2026-12'],
  )
  near(use[1]?.kmPerL, 660 / 40)
})

test('readings that cannot be true are dropped, and the rest still work', () => {
  const entries = [
    fill('2026-12-01', 55_000, 30),
    fill('2026-12-08', 554_400, 30),
    fill('2026-12-15', 55_900, 30),
  ]
  const readings = trustedReadings(myvi, entries)
  assert.deepEqual(
    readings.map((r) => r.km),
    [50_000, 55_000, 55_900],
  )
})

test('the odometer is estimated between and after readings', () => {
  const entries = [fill('2026-12-01', 58_000, 30), fill('2026-12-21', 59_000, 30)]
  const readings = trustedReadings(myvi, entries)
  assert.equal(odometerAt(myvi, readings, at('2026-12-11')).km, 58_500)
  assert.equal(odometerAt(myvi, readings, at('2026-12-21')).exact, true)
  const daily = dailyKm(myvi, readings, at('2026-12-28'))
  assert.equal(daily.known, true)
  const later = odometerAt(myvi, readings, at('2026-12-28'))
  assert.equal(later.exact, false)
  assert.ok(later.km > 59_000 && later.km < 59_600, String(later.km))
})

test('a new vehicle assumes an ordinary amount of driving', () => {
  const readings = trustedReadings(myvi, [])
  assert.deepEqual(dailyKm(myvi, readings, at('2026-07-01')), { km: 35, known: false })
  assert.equal(odometerAt(myvi, readings, at('2026-07-11')).km, 50_350)
})

test('distance in a period starts no earlier than the vehicle', () => {
  const readings = trustedReadings(myvi, [fill('2026-12-28', 58_630, 30)])
  const km = distanceBetween(myvi, readings, at('2026-01-01'), at('2026-12-28'))
  assert.equal(km, 8_630)
})

test('RM600 into a Myvi is eight tanks, and probably RM60', () => {
  assert.deepEqual(checkFill(301_510, 60_000, 36_000), {
    kind: 'too_much',
    tanks: 8,
    suggestSen: 6_000,
  })
  assert.equal(checkFill(36_500, 7_264, 36_000), null)
  assert.equal(checkFill(301_510, 60_000, null), null)
})

test('5,863 km after 58,162 is a dropped digit', () => {
  const readings = [{ at: at('2026-12-23'), km: 58_162 }]
  const check = checkOdometer(5_863, at('2026-12-28'), readings, 58_630)
  assert.equal(check?.kind, 'backwards')
  assert.ok(check?.kind === 'backwards' && check.suggestKm !== null)
  assert.ok(Math.abs((check?.kind === 'backwards' ? (check.suggestKm ?? 0) : 0) - 58_630) <= 9)
  assert.equal(checkOdometer(58_630, at('2026-12-28'), readings, 58_640), null)
})

test('a motorcycle tank runs down with distance and up with fuel', () => {
  const entries = [fill('2026-12-20', 12_300, 4.5), fill('2026-12-24', 12_400, 1, { full: false })]
  const level = tankLevel(entries, 4_500, 12_450, 42, (e) => e.odo_km ?? 0)
  // 150 km at 42 km/L is 3.57 L, less the litre put back.
  near((level?.leftMl ?? 0) / 1000, 4.5 - 150 / 42 + 1, 0.01)
  near(level?.rangeKm, (4.5 - 150 / 42 + 1) * 42, 0.5)
  assert.equal(level?.known, true)
})

const estimate = (entries: Parameters<typeof tanksOf>[0]) =>
  estimatesOf(entries, car, tanksOf(entries, car)).estimates
const part = (date: string, km: number | null, litres: number, level?: number) =>
  fill(date, km, litres, { full: false, level })

test('what the gauge fell by is burnt as well as what went in', () => {
  // 25 L in, and from three quarters of 36 L down to a half: 34 L over 442 km.
  const [got] = estimate([part('2026-12-01', 50_000, 25, 75), part('2026-12-08', 50_442, 25, 50)])
  near(got?.kmPerL, 13)
  assert.equal(got?.litresMl, 34_000)
  // 25 L at RM1.99 is RM49.75, and 34 L of it is RM67.66.
  assert.equal(got?.amountSen, 6_766)
})

test('a fill with no level said, or no reading, adds up to the next', () => {
  const got = estimate([
    part('2026-12-01', 50_000, 25, 50),
    part('2026-12-04', 50_100, 10),
    part('2026-12-06', null, 10, 50),
    part('2026-12-09', 50_390, 10, 50),
  ])
  assert.equal(got.length, 1)
  near(got[0]?.kmPerL, 13)
  assert.equal(got[0]?.fills.length, 3)
})

test('a short stretch waits, because the gauge is not that good', () => {
  const short = [part('2026-12-01', 50_000, 25, 50), part('2026-12-03', 50_130, 10, 50)]
  assert.deepEqual(estimatesOf(short, car, []), { estimates: [], short: [short[1]?.id] })
  const got = estimate([...short, part('2026-12-06', 50_260, 10, 50)])
  assert.equal(got.length, 1)
  assert.equal(got[0]?.km, 260)
})

test('a part fill between two full tanks leaves the measured figure alone', () => {
  const fills = [
    fill('2026-12-01', 50_000, 30),
    part('2026-12-08', 50_260, 20, 100 - 10),
    fill('2026-12-15', 50_520, 20),
  ]
  const tanks = tanksOf(fills, car)
  assert.deepEqual(
    tanks.map((t) => [t.entryId, t.km, t.litresMl]),
    [[fills[2]?.id, 520, 40_000]],
  )
  assert.deepEqual(
    estimate(fills).map((t) => t.entryId),
    [fills[1]?.id],
  )
})

test('filling up after a part fill is an estimate until there is a full tank before it', () => {
  const fills = [part('2026-12-01', 50_000, 25, 50), fill('2026-12-08', 50_260, 38)]
  assert.equal(tanksOf(fills, car).length, 0)
  // 38 L in, 18 of them to bring it up from a half.
  near(estimate(fills)[0]?.kmPerL, 13)
})

test('no tank size and a missed fill give no estimate', () => {
  const fills = [part('2026-12-01', 50_000, 25, 50), part('2026-12-08', 50_260, 20, 50)]
  assert.equal(estimatesOf(fills, { kind: 'car', tankMl: null }, []).estimates.length, 0)
  const missed = fill('2026-12-08', 50_260, 20, { full: false, level: 50, missed: true })
  // Neither is too short: there is nothing before them to measure from.
  assert.deepEqual(estimatesOf([fills[0] as typeof missed, missed], car, []), {
    estimates: [],
    short: [],
  })
})

test('an estimate far from the usual is not believed', () => {
  const got = estimate([
    fill('2026-11-01', 50_000, 30),
    fill('2026-11-10', 50_390, 30),
    fill('2026-11-20', 50_780, 30),
    fill('2026-12-01', 51_170, 30),
    part('2026-12-08', 51_800, 20, 90),
  ])
  assert.equal(got[0]?.suspect, 'missed_fill')
})

test('the tank is as full as the driver last said', () => {
  const level = (fills: ReturnType<typeof part>[]) =>
    tankLevel(fills, 36_000, 50_130, 13, (e) => e.odo_km ?? 0)
  assert.deepEqual(level([part('2026-12-01', 50_000, 20, 75)]), {
    leftMl: 17_000,
    rangeKm: 221,
    known: true,
  })
  assert.equal(level([part('2026-12-01', 50_000, 20)])?.known, false)
})
