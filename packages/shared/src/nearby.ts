import type { Power } from './schema.ts'
import { distanceKm, toRad } from './trip.ts'

export const POI_KINDS = ['fuel', 'charge', 'wash', 'workshop', 'tyres'] as const
export type PoiKind = (typeof POI_KINDS)[number]

/**
 * What to look for, in the order a driver of this vehicle needs it. The first is
 * what the map opens on. A plug-in hybrid takes both, and can always run on petrol.
 */
export const poiKindsFor = (power: Power | null): readonly PoiKind[] =>
  power === 'ev'
    ? ['charge', 'wash', 'workshop', 'tyres', 'fuel']
    : power === 'phev'
      ? ['fuel', 'charge', 'wash', 'workshop', 'tyres']
      : ['fuel', 'wash', 'workshop', 'tyres', 'charge']

export interface Poi {
  id: string
  kind: PoiKind
  /** Lower-case brand key, such as `petronas`, or null for an independent. */
  brand: string | null
  name: string
  lat: number
  lon: number
  street: string | null
  city: string | null
  /** What is known to be there. A missing key means nobody has said, not "no". */
  tags: {
    open24?: boolean
    hours?: string
    surau?: boolean
    toilet?: boolean
    air?: boolean
    shop?: boolean
    atm?: boolean
    cafe?: boolean
    wash?: boolean
    ev?: boolean
    ac?: number
    dc?: number
    sockets?: string[]
    operator?: string
    moto?: boolean
    phone?: string
  }
}

type Side = 'ahead' | 'across' | 'behind'

/**
 * Whether a station is on the driver's side of the road.
 *
 * Malaysia drives on the left, so a station a few metres to the left and ahead
 * can be turned into, and one a few metres to the right is across the divider
 * and usually means a U-turn. This only claims something about places close
 * beside the line the car is moving along. A station on another road gets no
 * label, which is better than a wrong one.
 */
export function sideOf(
  me: { lat: number; lon: number },
  headingDeg: number,
  place: { lat: number; lon: number },
): Side | null {
  const metres = distanceKm(me, place) * 1000
  if (metres < 25 || metres > 2_500) return null
  const north = (place.lat - me.lat) * 111_320
  const east = (place.lon - me.lon) * 111_320 * Math.cos(toRad(me.lat))
  const heading = toRad(headingDeg)
  const forward = north * Math.cos(heading) + east * Math.sin(heading)
  const right = east * Math.cos(heading) - north * Math.sin(heading)
  // A road bends, so the strip beside it widens with distance.
  const strip = 90 + metres * 0.06
  if (Math.abs(right) > strip) return null
  if (forward < -40) return 'behind'
  if (forward < 0) return null
  if (right < -8) return 'ahead'
  if (right > 8) return 'across'
  return null
}

export interface NearbyResult extends Poi {
  metres: number
  side: Side | null
}

export function rankNearby(
  places: readonly Poi[],
  me: { lat: number; lon: number },
  headingDeg: number | null,
): NearbyResult[] {
  return places
    .map((place) => ({
      ...place,
      metres: Math.round(distanceKm(me, place) * 1000),
      side: headingDeg === null ? null : sideOf(me, headingDeg, place),
    }))
    .sort((a, b) => effort(a) - effort(b))
}

/** A U-turn costs about as much time as another kilometre of driving. */
const effort = (r: { metres: number; side: Side | null }) =>
  r.metres + (r.side === 'across' ? 900 : r.side === 'behind' ? 1_200 : 0)

/** City driving, in minutes. */
export const driveMinutes = (metres: number, side: Side | null): number =>
  Math.max(1, Math.round((metres * 1.35) / 420 + (side === 'across' || side === 'behind' ? 2 : 0)))

/** The square a place is filed under, about 5.5 km a side, so nearby is nine lookups. */
export const cellOf = (lat: number, lon: number): string =>
  `${Math.floor(lat * 20)}:${Math.floor(lon * 20)}`

export function cellCentre(cell: string) {
  const match = /^(-?\d{1,4}):(-?\d{1,5})$/.exec(cell)
  if (!match) return null
  return { lat: (Number(match[1]) + 0.5) / 20, lon: (Number(match[2]) + 0.5) / 20 }
}

export function cellsAround(lat: number, lon: number, reach = 1): string[] {
  const y = Math.floor(lat * 20)
  const x = Math.floor(lon * 20)
  const cells: string[] = []
  for (let dy = -reach; dy <= reach; dy += 1) {
    for (let dx = -reach; dx <= reach; dx += 1) cells.push(`${y + dy}:${x + dx}`)
  }
  return cells
}
