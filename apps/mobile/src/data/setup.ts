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
  /** Null when nobody was asked about a quota, as with an electric car. */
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

/** The same vehicle in the account: one in use anywhere, or one of their own that was archived. */
function knownAs({ plate }: Vehicle, { vehicles, garageId }: Omit<Account, 'person'>) {
  const same = vehicles.filter((v) => plateKey(v.plate) === plateKey(plate))
  return (
    same.find((v) => v.archived_at === null) ?? same.find((v) => v.garage_id === garageId) ?? null
  )
}

/**
 * What was set up before signing in, as changes to the account's own garage.
 *
 * Somebody who turns out to have an account keeps what is in it: a vehicle it already
 * has is left alone, and so is their quota. One they had archived is back in use.
 */
export function settleSetup(setup: Setup, account: Account): Change[] {
  const { garageId, person } = account
  const own = account.vehicles.filter((v) => v.garage_id === garageId)
  const vehicles = setup.vehicles.filter((v) => !knownAs(v, account))
  // After the last one in use, wherever the others have been moved to.
  const last = Math.max(
    -1,
    ...account.vehicles.flatMap((v) => (v.archived_at === null ? [v.sort] : [])),
  )
  const added = new Set(vehicles.map((v) => v.id))
  const changes: Change[] = []
  if (setup.person && person && own.length === 0) {
    const { budi, quota_ml } = setup.person
    if (budi !== person.budi || quota_ml !== person.quota_ml) {
      changes.push({ table: 'person', put: { ...person, budi, quota_ml } })
    }
  }
  for (const v of setup.vehicles) {
    const known = knownAs(v, account)
    if (known?.archived_at) {
      changes.push({ table: 'vehicle', put: { ...known, archived_at: null } })
    }
  }
  vehicles.forEach((v, i) => {
    changes.push({
      table: 'vehicle',
      put: {
        ...v,
        garage_id: garageId,
        person_id: person?.id ?? null,
        sort: last + 1 + i,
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
    const { state, queue } = openSetup()
    const setup = state.tables
    const vehicles = Object.values(setup.vehicle).sort((a, b) => a.sort - b.sort)
    if (!vehicles.length) return forgetSetup()
    const now = tables()
    const before = Object.values(now.vehicle)
    try {
      const changes = settleSetup(
        {
          person: queue.some((q) => q.table === 'person')
            ? (Object.values(setup.person)[0] ?? null)
            : null,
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
      const known = first && knownAs(first, { garageId, vehicles: before })
      if (known) choose(known.id)
      forgetSetup()
      track('Setup Finished', { vehicles: vehicles.length, tracks: getTracks().join(',') })
    } catch (error) {
      // No room on the phone. The setup is still there for the next start.
      reportError(error, { where: 'setup arrival' })
    }
  }, [ready, garageId, tables, write, choose, userId])
}
