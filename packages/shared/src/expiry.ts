import type { Document, Entry, Vehicle } from './schema.ts'
import type { DateString } from './time.ts'

const FIELD = { insurance: 'insurance_until', road_tax: 'road_tax_until' } as const

/** A renewal in the logbook or a paper in the glovebox. Either can say when cover ends. */
export type ExpiryRecord = Entry | Document

interface Said {
  id: string
  vehicleId: string
  type: keyof typeof FIELD
  until: DateString
  policy?: Pick<Vehicle, 'insurer' | 'ncd_percent'>
}

function saidBy(record: ExpiryRecord | null): Said | null {
  if (!record) return null
  if ('kind' in record) {
    if (record.kind !== 'cover') return null
    const { type, until } = record.detail
    return {
      id: record.id,
      vehicleId: record.vehicle_id,
      type,
      until,
      policy:
        type === 'insurance'
          ? {
              insurer: record.detail.insurer ?? null,
              ncd_percent: record.detail.ncd_percent ?? null,
            }
          : undefined,
    }
  }
  const { id, type, until, vehicle_id: vehicleId } = record
  if ((type !== 'insurance' && type !== 'road_tax') || !until || !vehicleId) return null
  return { id, vehicleId, type, until }
}

/**
 * The vehicles whose expiry moves when a record is saved, corrected or deleted.
 *
 * `was` is the record before (null for a new one) and `now` is after (null for a
 * deleted one). A new date only moves an expiry forward, so logging an old renewal
 * does not undo a new one. When the vehicle's date is the one `was` gave it, the
 * date is worked out again from the records that are left. Any other date was
 * typed on the vehicle or came from another record, and stays.
 */
export function settleExpiry(
  was: ExpiryRecord | null,
  now: ExpiryRecord | null,
  garage: {
    vehicles: readonly Vehicle[]
    entries: readonly Entry[]
    documents: readonly Document[]
  },
): Vehicle[] {
  const before = saidBy(was)
  const after = saidBy(now)
  if (
    before &&
    after &&
    before.vehicleId === after.vehicleId &&
    before.type === after.type &&
    before.until === after.until &&
    before.policy?.insurer === after.policy?.insurer &&
    before.policy?.ncd_percent === after.policy?.ncd_percent
  ) {
    return []
  }
  const moved = new Map<string, Vehicle>()
  const find = (id: string) => moved.get(id) ?? garage.vehicles.find((v) => v.id === id)
  const set = (vehicle: Vehicle, type: Said['type'], record: Said | null) => {
    // Papers can supply a date but say nothing about the policy. Only clear
    // details when the renewal that supplied them has gone.
    const clear = type === 'insurance' && before?.policy && before.vehicleId === vehicle.id
    moved.set(vehicle.id, {
      ...vehicle,
      [FIELD[type]]: record?.until ?? null,
      ...(record?.policy ?? (clear ? { insurer: null, ncd_percent: null } : {})),
    })
  }

  const old = before && find(before.vehicleId)
  if (before && old && old[FIELD[before.type]] === before.until) {
    const left = [...garage.entries, ...garage.documents]
      .filter((r) => r.id !== before.id)
      .map(saidBy)
      .concat(after)
      .filter((s): s is Said => s?.vehicleId === before.vehicleId && s.type === before.type)
    // Prefer a renewal over a paper with the same expiry.
    const latest = left.reduce<Said | null>(
      (best, row) =>
        !best || row.until > best.until || (row.until === best.until && row.policy) ? row : best,
      null,
    )
    set(old, before.type, latest)
  }
  const next = after && find(after.vehicleId)
  if (after && next) {
    const current = next[FIELD[after.type]]
    if (after.until > (current ?? '') || (after.policy && after.until === current)) {
      set(next, after.type, after)
    }
  }
  return [...moved.values()].filter((v) => {
    const original = garage.vehicles.find((o) => o.id === v.id)
    return (
      original?.insurance_until !== v.insurance_until ||
      original?.road_tax_until !== v.road_tax_until ||
      original?.insurer !== v.insurer ||
      original?.ncd_percent !== v.ncd_percent
    )
  })
}
