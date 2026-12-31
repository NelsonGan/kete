import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dateOf, trialDates, trialNotice, yearlySaving } from '../src/index.ts'
import { at as moment } from './helpers.ts'

const at = (price: number, currencyCode = 'MYR') => ({ price, currencyCode })

test('a year is compared with twelve months, and never promises more than it saves', () => {
  assert.equal(yearlySaving(at(60), at(10)), 50)
  assert.equal(yearlySaving(at(79.9), at(9.9)), 32)
  assert.equal(yearlySaving(at(90), at(10)), 25)
})

test('nothing is said without both prices, in two currencies or for next to nothing', () => {
  assert.equal(yearlySaving(at(60), undefined), null)
  assert.equal(yearlySaving(undefined, at(10)), null)
  assert.equal(yearlySaving(at(60, 'SGD'), at(10)), null)
  assert.equal(yearlySaving(at(60), at(0)), null)
  assert.equal(yearlySaving(at(118), at(10)), null)
  assert.equal(yearlySaving(at(130), at(10)), null)
  assert.equal(yearlySaving(at(0.01), at(1e9)), null)
  assert.equal(yearlySaving(at(60), at(Number.POSITIVE_INFINITY)), null)
})

test('a trial says on which day it ends, and reminds two days before', () => {
  const now = moment('2026-12-31', 15)
  assert.deepEqual(trialDates({ unit: 'days', count: 7 }, now), {
    endsOn: '2027-01-07',
    noticeOn: '2027-01-05',
  })
  assert.deepEqual(trialDates({ unit: 'months', count: 1 }, moment('2027-01-31')), {
    endsOn: '2027-02-28',
    noticeOn: '2027-02-26',
  })
  // The shortest one a store has still has a day for it. A shorter one would remind at once.
  assert.equal(trialDates({ unit: 'days', count: 3 }, now).noticeOn, '2027-01-01')
  assert.equal(trialDates({ unit: 'days', count: 2 }, now).noticeOn, null)
})

test('the reminder comes on the day the screen named, more than a day before the payment', () => {
  for (const hour of [0, 9, 23]) {
    const now = moment('2026-12-31', hour)
    const expires_at = now + 7 * 86_400_000
    const { noticeOn, endsOn } = trialDates({ unit: 'days', count: 7 }, now)
    const notice = trialNotice({ trial: true, renews: true, expires_at }, now)
    assert.ok(notice)
    assert.deepEqual([dateOf(notice.at), notice.endsOn], [noticeOn, endsOn])
    assert.ok(expires_at - notice.at > 86_400_000, String(hour))
  }
})

test('nobody is reminded of a payment that will not come', () => {
  const now = moment('2026-12-31')
  const running = { trial: true, renews: true, expires_at: now + 7 * 86_400_000 }
  assert.equal(trialNotice(null, now), null)
  assert.equal(trialNotice({ ...running, renews: false }, now), null)
  assert.equal(trialNotice({ ...running, trial: false }, now), null)
  assert.equal(trialNotice({ ...running, expires_at: null }, now), null)
  assert.equal(trialNotice({ ...running, expires_at: now + 86_400_000 }, now), null)
})
