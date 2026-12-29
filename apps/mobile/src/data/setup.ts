import { type Person, plateKey, type Reminder, type Vehicle } from '@kete/shared'
import { useLayoutEffect } from 'react'
import { getTracks } from '@/features/tracks/choices'
import { track } from '@/lib/analytics'
import { reportError } from '@/lib/errors'
import { useCurrentVehicle } from './current'
import {
  forgetSetup,
  openSetup,
  useOwnGarage,
  useSyncStatus,
  useTablesNow,
  useWrite,
} from './garage'
import type { Change } from './replica'

interface Setup {
  person: Person | null
  vehicles: readonly Vehicle[]
  reminders: readonly Reminder[]
}
interface Account {
  garageId: string
  /** The driver this account is. */
  person: Person | null
  /** Every vehicle they can see, sold ones and those in a garage shared with them too. */
  vehicles: readonly Vehicle[]
}

/** The one of these with the same plate, however it was typed. */
const samePlate = (vehicles: readonly Vehicle[], { plate }: Vehicle) =>
  vehicles.find((v) => plateKey(v.plate) === plateKey(plate))

/**
 * What was set up before signing in, as changes to the account's own garage.
 *
 * Somebody who turns out to have an account keeps what is in it: a vehicle it already
 * has is left alone, and so is their quota.
 */
export function settleSetup(setup: Setup, account: Account): Change[] {
  const { garageId, person } = account
  const own = account.vehicles.filter((v) => v.garage_id === garageId)
  const vehicles = setup.vehicles.filter((v) => !samePlate(account.vehicles, v))
  const added = new Set(vehicles.map((v) => v.id))
  const changes: Change[] = []
  if (setup.person && person && own.length === 0) {
    const { budi, quota_ml } = setup.person
    if (budi !== person.budi || quota_ml !== person.quota_ml) {
      changes.push({ table: 'person', put: { ...person, budi, quota_ml } })
    }
  }
  vehicles.forEach((v, i) => {
    changes.push({
      table: 'vehicle',
      put: {
        ...v,
        garage_id: garageId,
        person_id: person?.id ?? null,
        sort: own.length + i,
      },
    })
  })
  for (const r of setup.reminders) {
    if (added.has(r.vehicle_id)) {
      changes.push({ table: 'reminder', put: { ...r, garage_id: garageId } })
    }
  }
  return changes
}

/** Moves the setup into the account, once the server has said what the account has. */
export function useSetupArrival(userId: string): void {
  const { ready } = useSyncStatus()
  const garageId = useOwnGarage()?.id
  const tables = useTablesNow()
  const write = useWrite()
  const [, choose] = useCurrentVehicle()
  // Before the screen is drawn, so nobody is told their garage is empty.
  useLayoutEffect(() => {
    if (!ready || !garageId) return
    const setup = openSetup().state.tables
    const vehicles = Object.values(setup.vehicle).sort((a, b) => a.sort - b.sort)
    if (!vehicles.length) return forgetSetup()
    const now = tables()
    const before = Object.values(now.vehicle)
    try {
      const changes = settleSetup(
        {
          person: Object.values(setup.person)[0] ?? null,
          vehicles,
          reminders: Object.values(setup.reminder),
        },
        {
          garageId,
          person:
            Object.values(now.person).find(
              (p) => p.garage_id === garageId && p.user_id === userId,
            ) ?? null,
          vehicles: before,
        },
      )
      if (changes.length) write(...changes)
      // The app opens on the vehicle set up first, under the id the account knows it by.
      const [first] = vehicles
      const known = first && samePlate(before, first)
      if (known) choose(known.id)
      forgetSetup()
      track('Setup Finished', { vehicles: vehicles.length, tracks: getTracks().join(',') })
    } catch (error) {
      // No room on the phone. The setup is still there for the next start.
      reportError(error, { where: 'setup arrival' })
    }
  }, [ready, garageId, tables, write, choose, userId])
}
