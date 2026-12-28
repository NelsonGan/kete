import type { Person, Vehicle, WorkTrip } from '@kete/shared'
import { useDriver, usePeople } from '@/data'

/** `Bangsar – Shah Alam`, or whichever end is known. */
export const tripName = ({ detail }: WorkTrip): string | null =>
  [detail.from, detail.to].filter(Boolean).join(' – ') || detail.purpose || null

/** The different trips made lately, newest first, to log again without typing. */
export function recentTrips(trips: readonly WorkTrip[], most = 5): WorkTrip[] {
  const seen = new Map<string, WorkTrip>()
  for (const trip of [...trips].sort((a, b) => b.at - a.at)) {
    const key = `${tripName(trip)?.toLowerCase()}|${trip.detail.km}`
    if (!seen.has(key)) seen.set(key, trip)
  }
  return [...seen.values()].slice(0, most)
}

/** Whose trips they are when nobody was set, so a claim always has a name on it. */
export function useUsualDriver(vehicle: Vehicle): Person | null {
  const driver = useDriver(vehicle)
  const people = usePeople(vehicle.garage_id)
  return driver ?? people[0] ?? null
}
