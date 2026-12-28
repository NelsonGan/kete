import type { Poi } from '@kete/shared'

/**
 * The place a list was showing, for the screen about it. It is already on the
 * phone, so opening it needs neither a signal nor a wait.
 */
const seen = new Map<string, Poi>()
export const rememberPlace = (poi: Poi) => void seen.set(poi.id, poi)
export const placeSeen = (id: string): Poi | null => seen.get(id) ?? null
