import type { CostGroup } from './costs.ts'
import type { CareJob } from './reference.ts'
import type { Entry, EntryOf, Reminder } from './schema.ts'
import { DAY_MS } from './time.ts'

/**
 * What one ordinary day on the road costs, for somebody whose vehicle is their
 * work. Fuel is paid today. Tyres, oil and a chain are paid later, so their share
 * of today is worked out from how far each one lasts.
 */
export interface DayCost {
  parts: { group: CostGroup; sen: number }[]
  totalSen: number
  /** To put aside each day, so the next set of tyres is already paid for. */
  asideSen: number
}

export function dayCost(input: {
  km: number
  energySenPerKm: number
  kind: 'car' | 'motorcycle'
  reminders: readonly Reminder[]
  jobs: readonly CareJob[]
  /** A year of road tax and insurance. */
  coverSen: number
  entries: readonly Entry[]
  now: number
}): DayCost {
  const { km, reminders, jobs, entries, now, kind } = input
  let aside = 0
  for (const reminder of reminders) {
    if (!reminder.enabled) continue
    // The service visit is its oil: the rest of what it covers is its own job.
    const id = reminder.item === 'service' ? 'engine_oil' : reminder.item
    const paid = entries
      .filter(
        (e): e is EntryOf<'care'> =>
          e.kind === 'care' && e.detail.items.some((i) => i.id === id && i.cost_sen !== undefined),
      )
      .reduce<EntryOf<'care'> | null>((a, b) => (!a || b.at > a.at ? b : a), null)
    const own = paid?.detail.items.find((i) => i.id === id)?.cost_sen
    const usual = jobs.find((j) => j.id === id)?.[kind]?.price
    const price = own ?? (usual ? (usual[0] + usual[1]) / 2 : 0)
    // By whichever comes first, as it falls due in real life.
    const byKm = reminder.every_km ? (km / reminder.every_km) * price : 0
    const byDate = reminder.every_months ? price / (reminder.every_months * 30.4) : 0
    aside += Math.max(byKm, byDate)
  }
  const tolls = entries.filter(
    (e) => (e.kind === 'toll' || e.kind === 'parking') && e.at > now - 30 * DAY_MS && e.at <= now,
  )
  const parts = [
    { group: 'fuel' as const, sen: km * input.energySenPerKm },
    { group: 'care' as const, sen: aside },
    { group: 'cover' as const, sen: input.coverSen / 365 },
    { group: 'toll' as const, sen: tolls.reduce((sum, e) => sum + e.amount_sen, 0) / 30 },
  ].map((p) => ({ ...p, sen: Math.round(p.sen) }))
  return {
    parts,
    totalSen: parts.reduce((sum, p) => sum + p.sen, 0),
    asideSen: Math.round(aside),
  }
}
