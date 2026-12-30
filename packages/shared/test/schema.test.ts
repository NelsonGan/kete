import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  formatPlate,
  isId,
  isPlausiblePlate,
  newId,
  normaliseScan,
  regionOfPlate,
  validateRow,
} from '../src/index.ts'
import { fill, myvi } from './helpers.ts'

test('ids sort by time and survive a check', () => {
  const early = newId(1_000)
  const late = newId(1_800_000_000_000)
  assert.ok(early < late)
  assert.ok(isId(early) && isId(late))
  assert.equal(new Set(Array.from({ length: 500 }, () => newId())).size, 500)
  assert.equal(isId('../../etc/passwd'), false)
})

test('a real vehicle and fill pass as they are', () => {
  assert.equal(validateRow('vehicle', myvi).ok, true)
  assert.equal(validateRow('entry', fill('2026-12-28', 58_630, 30.15)).ok, true)
})

test('a missing optional field becomes null, so an older app keeps working', () => {
  const { insurer: _, ...older } = myvi
  const result = validateRow('vehicle', older)
  assert.ok(result.ok && result.row.insurer === null)
})

test('the first wrong field is named', () => {
  const bad = (row: object) => {
    const result = validateRow('entry', row)
    return result.ok ? null : result.field
  }
  const good = fill('2026-12-28', 58_630, 30.15)
  assert.equal(bad({ ...good, amount_sen: -1 }), 'amount_sen')
  assert.equal(bad({ ...good, amount_sen: 60.5 }), 'amount_sen')
  assert.equal(bad({ ...good, id: 'x' }), 'id')
  assert.equal(bad({ ...good, at: 1_800_000_000 }), 'at')
  assert.equal(bad({ ...good, detail: { litres_ml: 1 } }), 'detail.grade')
  assert.equal(bad({ ...good, kind: 'nonsense' }), 'kind')
  assert.equal(bad({ ...good, detail: { ...good.detail, budi_ml: 99_000 } }), 'detail.budi_ml')
  assert.equal(bad(fill('2026-12-28', 58_630, 1_000.01)), 'detail.litres_ml')
  const worked = (worked_out: unknown) => bad({ ...good, detail: { ...good.detail, worked_out } })
  assert.deepEqual([worked('litres'), worked('amount'), worked(null)], [null, null, null])
  assert.equal(worked('both'), 'detail.worked_out')
})

test('unknown columns are dropped, unknown details are kept', () => {
  const result = validateRow('entry', {
    ...fill('2026-12-28', 58_630, 30.15),
    rev: 9,
    created_by: 'someone-else',
    detail: { ...fill('2026-12-28', 1, 30.15).detail, pump_no: 4 },
  })
  assert.ok(result.ok)
  assert.equal('created_by' in result.row, false)
  assert.equal((result.row.detail as unknown as { pump_no: number }).pump_no, 4)
})

test('plates are tidied the way they are painted', () => {
  assert.equal(formatPlate('vjy4827'), 'VJY 4827')
  assert.equal(formatPlate('w1234a'), 'W 1234 A')
  assert.equal(formatPlate(' v-q c 5021 '), 'VQC 5021')
  assert.equal(formatPlate('putrajaya1'), 'PUTRAJAYA 1')
  assert.equal(isPlausiblePlate('VJY 4827'), true)
  assert.equal(isPlausiblePlate('4827'), false)
  assert.equal(regionOfPlate('SAB 1234'), 'sabah')
  assert.equal(regionOfPlate('QAA 1234 B'), 'sarawak')
  assert.equal(regionOfPlate('VJY 4827'), 'peninsular')
})

test('a pump photo is checked by multiplying it out', () => {
  const good = normaliseScan({
    kind: 'pump',
    amount_rm: 60,
    litres: 30.15,
    price_per_litre_rm: 1.99,
  })
  assert.deepEqual(
    [good.amount_sen, good.litres_ml, good.price_sen, good.adds_up],
    [6_000, 30_150, 199, true],
  )
  const misread = normaliseScan({
    kind: 'pump',
    amount_rm: '80.00',
    litres: 30.15,
    price_per_litre_rm: 1.99,
  })
  assert.equal(misread.adds_up, false)
})

test('a missing pump row is worked out from the other two', () => {
  const noPrice = normaliseScan({ kind: 'pump', amount_rm: 60, litres: 30.15 })
  assert.equal(noPrice.price_sen, 199)
  assert.equal(noPrice.adds_up, null)
  const noLitres = normaliseScan({ kind: 'pump', amount_rm: 60, price_per_litre_rm: 1.99 })
  assert.equal(noLitres.litres_ml, 30_150)
})

test('nonsense from the model is an unclear photo, not a crash', () => {
  for (const raw of [null, 'text', 42, [], { kind: 'cat', amount_rm: 'NaN', lines: 'x' }]) {
    const result = normaliseScan(raw)
    assert.equal(result.kind, 'unclear')
    assert.equal(result.amount_sen, null)
  }
  assert.equal(normaliseScan({ kind: 'odometer', odometer_km: 99_999_999 }).odometer_km, null)
})

test('how full a tank was left is a percentage, and need not be there', () => {
  const { detail, ...rest } = fill('2026-12-01', 50_000, 20, { full: false })
  const check = (level_after?: unknown) =>
    validateRow('entry', { ...rest, detail: { ...detail, level_after } })
  for (const level of [undefined, null, 0, 38, 100]) assert.equal(check(level).ok, true)
  for (const level of [-1, 101, 37.5, '50']) assert.equal(check(level).ok, false)
})
