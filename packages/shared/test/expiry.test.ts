import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Document, type Entry, newId, settleExpiry, type Vehicle } from '../src/index.ts'
import { at, entry, G, myvi, V } from './helpers.ts'

const cover = (until: string, type: 'insurance' | 'road_tax' = 'insurance') =>
  entry('cover', at('2026-12-01'), { type, until })
const paper = (until: string | null): Document => ({
  id: newId(),
  garage_id: G,
  vehicle_id: V,
  person_id: null,
  entry_id: null,
  type: 'insurance',
  title: null,
  until,
  media: [],
  note: null,
})
const car = (until: string | null): Vehicle => ({ ...myvi, insurance_until: until })
const garage = (vehicle: Vehicle, entries: Entry[] = [], documents: Document[] = []) => ({
  vehicles: [vehicle],
  entries,
  documents,
})
const dates = (moved: Vehicle[]) => moved.map((v) => v.insurance_until)

test('a new renewal moves the date forward and never back', () => {
  assert.deepEqual(dates(settleExpiry(null, cover('2027-12-01'), garage(car('2026-12-01')))), [
    '2027-12-01',
  ])
  assert.deepEqual(dates(settleExpiry(null, cover('2027-12-01'), garage(car(null)))), [
    '2027-12-01',
  ])
  assert.deepEqual(settleExpiry(null, cover('2025-12-01'), garage(car('2026-12-01'))), [])
})

test('2037 corrected to 2027 takes the vehicle back with it', () => {
  const wrong = cover('2037-12-01')
  const right = { ...wrong, detail: { ...wrong.detail, until: '2027-12-01' } } as Entry
  const older = cover('2026-12-01')
  const moved = settleExpiry(wrong, right, garage(car('2037-12-01'), [wrong, older]))
  assert.deepEqual(dates(moved), ['2027-12-01'])
  assert.equal(moved[0]?.road_tax_until, myvi.road_tax_until)
})

test('deleting a wrong record goes back to the latest one left, log or glovebox', () => {
  const wrong = cover('2037-12-01')
  const left = [wrong, cover('2026-12-01'), cover('2030-01-01', 'road_tax')]
  assert.deepEqual(
    dates(settleExpiry(wrong, null, garage(car('2037-12-01'), left, [paper('2027-12-01')]))),
    ['2027-12-01'],
  )
  assert.deepEqual(dates(settleExpiry(wrong, null, garage(car('2037-12-01'), [wrong]))), [null])
})

test('a date typed on the vehicle survives its records', () => {
  const wrong = cover('2037-12-01')
  assert.deepEqual(settleExpiry(wrong, null, garage(car('2027-03-08'), [wrong])), [])
  // Adding a photo to the old record is not a reason to believe its date again.
  assert.deepEqual(
    settleExpiry(wrong, { ...wrong, media: [newId()] }, garage(car('2027-03-08'), [wrong])),
    [],
  )
})

test('a paper that loses its date, or changes type, no longer counts', () => {
  const doc = paper('2037-12-01')
  const all = garage(car('2037-12-01'), [cover('2027-12-01')], [doc])
  assert.deepEqual(dates(settleExpiry(doc, { ...doc, until: null }, all)), ['2027-12-01'])
  assert.deepEqual(dates(settleExpiry(doc, { ...doc, type: 'other' }, all)), ['2027-12-01'])
})

test('a record moved to another vehicle settles both', () => {
  const other = { ...car('2026-06-01'), id: newId(8) }
  const wrong = cover('2027-12-01')
  const moved = settleExpiry(
    wrong,
    { ...wrong, vehicle_id: other.id },
    {
      vehicles: [car('2027-12-01'), other],
      entries: [wrong],
      documents: [],
    },
  )
  assert.deepEqual(
    moved.map((v) => [v.id, v.insurance_until]),
    [
      [V, null],
      [other.id, '2027-12-01'],
    ],
  )
})

test('the current renewal supplies the insurer and NCD even after a correction or deletion', () => {
  const previous = entry('cover', at('2025-12-01'), {
    type: 'insurance',
    until: '2026-12-01',
    insurer: 'A',
    ncd_percent: 25,
  })
  const latest = entry('cover', at('2026-12-01'), {
    type: 'insurance',
    until: '2027-12-01',
    insurer: 'B',
    ncd_percent: 30,
  })
  const vehicle = { ...car('2027-12-01'), insurer: 'B', ncd_percent: 30 }
  const all = garage(vehicle, [previous, latest], [paper('2026-12-01')])
  assert.deepEqual(settleExpiry(latest, null, all), [
    { ...vehicle, insurance_until: '2026-12-01', insurer: 'A', ncd_percent: 25 },
  ])
  assert.deepEqual(settleExpiry(latest, null, garage(vehicle, [latest])), [
    { ...vehicle, insurance_until: null, insurer: null, ncd_percent: null },
  ])
  const edited = entry(
    'cover',
    latest.at,
    { type: 'insurance', until: '2027-12-01', insurer: 'C', ncd_percent: 0 },
    { id: latest.id },
  )
  assert.deepEqual(settleExpiry(latest, edited, all), [
    { ...vehicle, insurer: 'C', ncd_percent: 0 },
  ])
})
