import { type Document, type DocumentType, type EntryOf, newId, type Vehicle } from '@kete/shared'
import { useMemo } from 'react'
import { useDriver, useEntries, useTable } from '@/data'
import type { IconName } from '@/ui'

/** The four papers a driver is asked for, in the order they stack. */
export const MAIN = [
  'grant',
  'licence',
  'insurance',
  'road_tax',
] as const satisfies readonly DocumentType[]

export const PAPER_LOOK: Record<DocumentType, { background: string; ink: string; icon: IconName }> =
  {
    grant: { background: '#CDD2D9', ink: '#15181D', icon: 'file-text-fill' },
    licence: { background: '#008055', ink: '#FFFFFF', icon: 'identification-card-fill' },
    insurance: { background: '#7A4FE0', ink: '#FFFFFF', icon: 'shield-check-fill' },
    road_tax: { background: '#FFCB05', ink: '#15181D', icon: 'seal-check-fill' },
    receipt: { background: '#1763E0', ink: '#FFFFFF', icon: 'receipt-fill' },
    warranty: { background: '#F0562B', ink: '#15181D', icon: 'certificate-fill' },
    other: { background: '#616973', ink: '#FFFFFF', icon: 'file-text-fill' },
  }

export interface Paper {
  type: DocumentType
  document: Document | null
  until: string | null
}

/** What is in the glovebox of a vehicle, and which of the main four are still missing. */
export function usePapers(vehicle: Vehicle) {
  const documents = useTable('document')
  const driver = useDriver(vehicle)
  const entries = useEntries(vehicle.id)
  return useMemo(() => {
    const mine = Object.values(documents)
      .filter(
        (d) =>
          d.vehicle_id === vehicle.id ||
          (d.vehicle_id === null && d.garage_id === vehicle.garage_id),
      )
      .sort((a, b) => (a.id < b.id ? 1 : -1))
    const main = MAIN.map((type): Paper => {
      // A licence belongs to a person, so it is the driver's and not the car's.
      const document =
        mine.find(
          (d) =>
            d.type === type && (type !== 'licence' || !d.person_id || d.person_id === driver?.id),
        ) ?? null
      const until =
        document?.until ??
        (type === 'insurance'
          ? vehicle.insurance_until
          : type === 'road_tax'
            ? vehicle.road_tax_until
            : null)
      return { type, document, until }
    })
    const shown = new Set(main.map((p) => p.document?.id))
    return {
      main,
      others: mine.filter((d) => !shown.has(d.id)),
      receipts: entries.filter((e) => e.media.length > 0),
      driver,
    }
  }, [documents, vehicle, driver, entries])
}

export const blankDocument = (
  vehicle: Vehicle,
  type: DocumentType,
  personId: string | null,
): Document => ({
  id: newId(),
  garage_id: vehicle.garage_id,
  vehicle_id: type === 'licence' ? null : vehicle.id,
  person_id: type === 'licence' ? personId : null,
  entry_id: null,
  type,
  title: null,
  until: null,
  media: [],
  note: null,
})

export type Care = EntryOf<'care'>
