import { formatPlate } from '@kete/shared'

/** The vehicle a visitor chose, and what they chose about it. */
export interface SavedCar {
  id: string
  year: number
  engine: string | null
  paint: string
}
/** Either can be there without the other: a plate typed on the first car, or a car alone. */
export interface Saved {
  car?: SavedCar
  plate?: string
}

const KEY = 'kete.vehicle'

function carOf(value: unknown): SavedCar | undefined {
  const { id, year, engine, paint } = (value ?? {}) as Partial<Record<keyof SavedCar, unknown>>
  if (typeof id !== 'string' || typeof year !== 'number') return
  if (typeof paint !== 'string' || !/^#[0-9a-f]{6}$/i.test(paint)) return
  return { id, year, engine: typeof engine === 'string' ? engine : null, paint }
}

/** What this browser kept. Nothing when it keeps nothing, or it is not as we wrote it. */
export function recall(from: () => Storage = () => localStorage): Saved {
  try {
    const kept = JSON.parse(from().getItem(KEY) ?? '{}')
    const plate = typeof kept?.plate === 'string' ? formatPlate(kept.plate) : ''
    return { car: carOf(kept?.car), plate: plate || undefined }
  } catch {
    return {}
  }
}

/** Keeps one part and leaves the other as it was, which may be from another tab. */
export function keep(part: Saved, at: () => Storage = () => localStorage) {
  try {
    at().setItem(KEY, JSON.stringify({ ...recall(at), ...part }))
  } catch {
    // Storage is off or full. The page works without it.
  }
}
