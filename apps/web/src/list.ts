import type { Catalogue, CatalogueModel } from '@kete/shared'
import type { Ride, Shape } from './model.ts'

/**
 * Every model in the catalogue, packed for the browser: about 30 KB on the wire, and
 * fetched when somebody opens the picker. Figures are worked out at build time.
 */
export interface Packed {
  makes: Catalogue['makes']
  shapes: Record<Shape, { aspect: number; paints: Record<string, Picture> }>
  wears: Ride['wears'][]
  models: Row[]
}
/** A drawing by the colour it is in: small for the list, large for the dial. */
export type Picture = [small: string, large: string]

type Row = [
  id: string,
  make: number,
  name: string,
  alias: string,
  look: string,
  engine: string,
  goes: number,
  typical: 0 | 1,
  grade: Ride['grade'],
  face: Ride['face'],
  paint: string,
  drawing: Shape,
  aspect: number,
  width: number,
  taxWest: number | null,
  taxEast: number | null,
  wears: number,
]

export function pack(
  every: { model: CatalogueModel; ride: Ride }[],
  makes: Catalogue['makes'],
  shapes: Packed['shapes'],
): Packed {
  const wears: Ride['wears'][] = []
  const known = new Map<string, number>()
  const models = every.map(({ model, ride }): Row => {
    const key = JSON.stringify(ride.wears)
    const at = known.get(key) ?? wears.push(ride.wears) - 1
    known.set(key, at)
    return [
      model.id,
      makes.findIndex((m) => m.id === model.make),
      model.name,
      model.alias ?? '',
      ride.look,
      ride.engine,
      ride.goes,
      ride.typical ? 1 : 0,
      ride.grade,
      ride.face,
      ride.paint,
      ride.drawing,
      ride.aspect,
      ride.width,
      ride.tax.peninsular,
      ride.tax.sarawak,
      at,
    ]
  })
  return { makes, shapes, wears, models }
}

/** What `searchModels` looks through, which is a catalogue with only what it reads. */
export interface Listed {
  catalogue: Catalogue
  rideOf(id: string): Ride
}

export function unpack(packed: Packed, plate: string): Listed {
  const rides = new Map<string, Ride>()
  const models = packed.models.map((row, i) => {
    const [id, at, name, alias, look, engine, goes, typical, grade, face, paint, drawing] = row
    const [, , , , , , , , , , , , aspect, width, taxWest, taxEast, wears] = row
    const make = packed.makes[at]
    const kind = ['kapcai', 'scooter', 'sport'].includes(drawing) ? 'motorcycle' : 'car'
    rides.set(id, {
      look,
      name,
      make: make?.name ?? '',
      engine,
      kind,
      goes,
      typical: typical === 1,
      grade,
      face,
      paint,
      plate,
      drawing,
      aspect,
      width,
      tax: { peninsular: taxWest, sabah: taxEast, sarawak: taxEast },
      wears: packed.wears[wears] ?? [],
    })
    return { id, make: make?.id ?? '', name, alias: alias || undefined, kind, rank: i } as Omit<
      CatalogueModel,
      'n' | 'paint' | 'gens'
    > as CatalogueModel
  })
  return {
    catalogue: { makes: packed.makes, models },
    rideOf(id) {
      const ride = rides.get(id)
      if (!ride) throw new Error(`Not listed: ${id}`)
      return ride
    },
  }
}
