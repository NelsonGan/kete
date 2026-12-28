import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  addMonths,
  clockOf,
  dateOf,
  daysBetween,
  isDateString,
  monthGrid,
  monthOf,
  nextPriceDate,
  startOfDate,
  weekdayOf,
} from '../src/index.ts'
import { at } from './helpers.ts'

test('a moment belongs to the Malaysian day, not the UTC one', () => {
  // 00:30 on 1 January in Malaysia is still 31 December in UTC.
  const justAfterMidnight = Date.UTC(2026, 11, 31, 16, 30)
  assert.equal(dateOf(justAfterMidnight), '2027-01-01')
  assert.equal(monthOf(justAfterMidnight), '2027-01')
  assert.equal(dateOf(startOfDate('2026-12-28')), '2026-12-28')
  assert.deepEqual(clockOf(at('2026-12-28')), { hour: 9, minute: 41 })
})

test('months clamp to their last day', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28')
  assert.equal(addMonths('2027-12-31', 2), '2028-02-29')
  assert.equal(addMonths('2027-03-08', -2), '2027-01-08')
  assert.equal(addMonths('2026-07-14', 6), '2027-01-14')
})

test('weekdays start on Monday', () => {
  assert.equal(weekdayOf('2026-12-28'), 0)
  assert.equal(weekdayOf('2027-01-01'), 4)
})

test('December 2026 is the five weeks the design draws', () => {
  const grid = monthGrid('2026-12')
  assert.equal(grid.length, 35)
  assert.deepEqual(grid[0], { date: '2026-11-30', inMonth: false })
  assert.deepEqual(grid[34], { date: '2027-01-03', inMonth: false })
})

test('70 days from 28 December to 8 March', () => {
  assert.equal(daysBetween('2026-12-28', '2027-03-08'), 70)
})

test('prices change on the next Thursday', () => {
  assert.equal(nextPriceDate(at('2026-12-28')), '2026-12-31')
  assert.equal(nextPriceDate(at('2026-12-31')), '2027-01-07')
})

test('a date that does not exist is not a date', () => {
  assert.equal(isDateString('2026-02-30'), false)
  assert.equal(isDateString('2026-02-28'), true)
  assert.equal(isDateString(20260228), false)
})
