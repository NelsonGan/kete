jest.mock('react-native-nitro-modules', () => ({}))

import { newId, type Person, type Reminder, type Vehicle } from '@kete/shared'
import { act, renderHook } from 'expo-router/testing-library'
import type { ReactNode } from 'react'
import { useCurrentVehicle, useKeepCurrent } from '../current'
import {
  GarageProvider,
  openSetup,
  SetupProvider,
  useSync,
  useTable,
  useVehicles,
  useWrite,
} from '../garage'
import { settleSetup, useSetupArrival } from '../setup'

let mockOnline = false
const mockRows: { person: Person[]; vehicle: Vehicle[] } = { person: [], vehicle: [] }
const mockGarage = newId()
const mockSent: { table: string; put: { id: string; garage_id: string } }[] = []
jest.mock('@/lib/online', () => ({ isOnline: () => mockOnline }))
jest.mock('@/lib/env', () => ({ env: { apiUrl: 'https://example.test' } }))
jest.mock('../media', () => ({ keepGarageMedia: () => {}, sendMedia: () => {} }))
jest.mock('../api', () => ({
  ApiError: class extends Error {},
  api: async (path: string, options?: { json: { ops: typeof mockSent } }) => {
    if (path === '/v1/mutate') {
      mockSent.push(...(options?.json.ops ?? []))
      return {
        results: options?.json.ops.map((o) => ({
          op: (o as unknown as { op: string }).op,
          ok: true,
          changed: true,
          rev: 5,
          row: o.put,
        })),
      }
    }
    return {
      garages: [{ id: mockGarage, role: 'owner', pro: false, members: [] }],
      rows: {
        person: mockRows.person.map((r) => ({ ...r, rev: 1 })),
        vehicle: mockRows.vehicle.map((r) => ({ ...r, rev: 1 })),
      },
      cursor: 'c',
      full: [],
      gone: [],
    }
  },
}))

const car = (plate: string, extra: Partial<Vehicle> = {}) =>
  ({
    id: newId(),
    garage_id: 'g',
    plate,
    person_id: 'me',
    sort: 0,
    archived_at: null,
    ...extra,
  }) as Vehicle
const person = (extra: Partial<Person> = {}) =>
  ({ id: 'me', garage_id: 'g', user_id: null, budi: true, quota_ml: null, ...extra }) as Person
const reminder = (vehicle: Vehicle) =>
  ({ id: newId(), garage_id: 'g', vehicle_id: vehicle.id, item: 'service' }) as Reminder
const mine = person({ id: 'p', garage_id: 'G', user_id: 'u' })

test('a new account gets the vehicles, their reminders and the quota', () => {
  const one = car('VJY 4827')
  const changes = settleSetup(
    { person: person({ quota_ml: 600_000 }), vehicles: [one], reminders: [reminder(one)] },
    { garageId: 'G', person: mine, vehicles: [] },
  )
  expect(changes).toMatchObject([
    { table: 'person', put: { id: 'p', user_id: 'u', quota_ml: 600_000 } },
    { table: 'vehicle', put: { id: one.id, garage_id: 'G', person_id: 'p', sort: 0 } },
    { table: 'reminder', put: { garage_id: 'G', vehicle_id: one.id } },
  ])
})

test('an account with vehicles keeps its quota and the one it already has', () => {
  const same = car('VJY4827')
  const other = car('W 1234 A')
  const changes = settleSetup(
    {
      person: person({ budi: false }),
      vehicles: [same, other],
      reminders: [reminder(same), reminder(other)],
    },
    {
      garageId: 'G',
      person: mine,
      vehicles: [car('VJY 4827', { garage_id: 'G' })],
    },
  )
  expect(changes).toMatchObject([
    { table: 'vehicle', put: { id: other.id, sort: 1 } },
    { table: 'reminder', put: { vehicle_id: other.id } },
  ])
})

test('it goes after the last one, however the others were arranged', () => {
  const changes = settleSetup(
    { person: null, vehicles: [car('VMK 2208')], reminders: [] },
    {
      garageId: 'G',
      person: mine,
      vehicles: [
        car('X 1', { garage_id: 'shared', sort: 0 }),
        car('A 1', { garage_id: 'G', sort: 5 }),
        car('B 1', { garage_id: 'G', sort: 9, archived_at: 1 }),
      ],
    },
  )
  expect(changes).toMatchObject([{ table: 'vehicle', put: { sort: 6 } }])
})

test('one they had archived is back in use, and one archived by somebody else is not', () => {
  const archived = car('VJY 4827', { garage_id: 'G', archived_at: 1 })
  const setup = { person: null, vehicles: [car('VJY 4827')], reminders: [] }
  expect(settleSetup(setup, { garageId: 'G', person: mine, vehicles: [archived] })).toEqual([
    { table: 'vehicle', put: { ...archived, archived_at: null } },
  ])
  const theirs = { ...archived, garage_id: 'shared' }
  expect(settleSetup(setup, { garageId: 'G', person: mine, vehicles: [theirs] })).toMatchObject([
    { table: 'vehicle', put: { id: setup.vehicles[0]?.id, garage_id: 'G' } },
  ])
})

test('a quota nobody was asked about is left as it was', () => {
  const changes = settleSetup(
    { person: null, vehicles: [car('VMK 2208')], reminders: [] },
    { garageId: 'G', person: { ...mine, quota_ml: 800_000 }, vehicles: [] },
  )
  expect(changes.map((c) => c.table)).toEqual(['vehicle'])
})

test('a vehicle in a garage shared with them is not added a second time', () => {
  const changes = settleSetup(
    { person: person({ quota_ml: 600_000 }), vehicles: [car('VJY 4827')], reminders: [] },
    { garageId: 'G', person: mine, vehicles: [car('VJY 4827', { garage_id: 'shared' })] },
  )
  // Their own garage is still new, so the quota they said is theirs.
  expect(changes).toMatchObject([{ table: 'person', put: { quota_ml: 600_000 } }])
  expect(changes).toHaveLength(1)
})

test('what is set up survives a restart, waits for the server, and arrives once', async () => {
  const setup = await renderHook(() => useWrite(), {
    wrapper: ({ children }: { children: ReactNode }) => <SetupProvider>{children}</SetupProvider>,
  })
  const garage = openSetup().state.garages[0]?.id ?? ''
  const one = car('VJY 4827', { garage_id: garage })
  await act(() =>
    setup.result.current(
      { table: 'vehicle', put: one },
      { table: 'reminder', put: { ...reminder(one), garage_id: garage } },
    ),
  )
  await setup.unmount()
  expect(Object.keys(openSetup().state.tables.vehicle)).toEqual([one.id])
  expect(openSetup().state.garages[0]?.id).toBe(garage)

  mockRows.person = [{ ...mine, garage_id: mockGarage }]
  const account = await renderHook(
    () => {
      useSetupArrival('u')
      return { vehicles: useVehicles(), reminders: useTable('reminder'), sync: useSync() }
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <GarageProvider userId="u" onRefused={() => {}}>
          {children}
        </GarageProvider>
      ),
    },
  )
  // No signal yet: nothing is moved and nothing is lost.
  expect(account.result.current.vehicles).toEqual([])
  expect(Object.keys(openSetup().state.tables.vehicle)).toHaveLength(1)

  mockOnline = true
  await act(() => account.result.current.sync())
  await act(() => account.result.current.sync())
  expect(account.result.current.vehicles).toMatchObject([
    { id: one.id, garage_id: mockGarage, person_id: 'p' },
  ])
  expect(Object.values(account.result.current.reminders)).toHaveLength(1)
  expect(mockSent.map((o) => [o.table, o.put.garage_id])).toEqual([
    ['vehicle', mockGarage],
    ['reminder', mockGarage],
  ])
  expect(Object.keys(openSetup().state.tables.vehicle)).toEqual([])
})

test('the vehicle just set up stays the one shown, in an account that has others', async () => {
  const setup = await renderHook(() => ({ write: useWrite(), choose: useCurrentVehicle()[1] }), {
    wrapper: ({ children }: { children: ReactNode }) => <SetupProvider>{children}</SetupProvider>,
  })
  const fresh = car('WXY 1234', { garage_id: openSetup().state.garages[0]?.id ?? '' })
  await act(() => {
    setup.result.current.write({ table: 'vehicle', put: fresh })
    setup.result.current.choose(fresh.id)
  })
  await setup.unmount()

  mockRows.person = [{ ...mine, garage_id: mockGarage, user_id: 'u2' }]
  mockRows.vehicle = [car('VJY 4827', { garage_id: mockGarage })]
  mockOnline = true
  const account = await renderHook(
    () => {
      useSetupArrival('u2')
      useKeepCurrent()
      return { shown: useCurrentVehicle()[0], vehicles: useVehicles(), sync: useSync() }
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <GarageProvider userId="u2" onRefused={() => {}}>
          {children}
        </GarageProvider>
      ),
    },
  )
  await act(() => account.result.current.sync())
  expect(account.result.current.vehicles).toHaveLength(2)
  expect(account.result.current.shown?.id).toBe(fresh.id)
})
