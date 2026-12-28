import { type ExpiryRecord, settleExpiry } from '@kete/shared'
import { useCallback } from 'react'
import { useTable } from '@/data'

/** The changes to vehicles that go with saving, correcting or deleting a renewal or a paper. */
export function useSettleExpiry() {
  const vehicles = useTable('vehicle')
  const entries = useTable('entry')
  const documents = useTable('document')
  return useCallback(
    (was: ExpiryRecord | null, now: ExpiryRecord | null) =>
      settleExpiry(was, now, {
        vehicles: Object.values(vehicles),
        entries: Object.values(entries),
        documents: Object.values(documents),
      }).map((put) => ({ table: 'vehicle' as const, put })),
    [vehicles, entries, documents],
  )
}
