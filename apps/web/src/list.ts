import {
  type Catalogue,
  type CatalogueGen,
  type CatalogueModel,
  genIn,
  yearsOf,
} from '@kete/shared'
import type { Ride, Shape } from './model.ts'

/**
 * Models packed for the browser, with every year's shape and every engine. Figures are
 * worked out at build time. The page carries the few that are one tap away, and the
 * whole catalogue is fetched when somebody opens the picker.
 */
export interface Packed {
  makes: Catalogue['makes']
  wears: Ride['wears'][]
  models: Row[]
}
/** The whole catalogue, and the drawings to fall back to. */
export type ListFile = Packed & {
  shapes: Record<Shape, { paints: Record<string, Picture> }>
}
/** A drawing by the colour it is in: small for the list, large for the dial. */
export type Picture = [small: string, large: string]

type Row = [
  id: string,
  make: number,
  name: string,
  alias: string,
  paint: string,
  plate: string,
  shapes: ShapeRow[],
]
type ShapeRow = [
  from: number,
  to: number | null,
  look: string,
  drawing: Shape,
  aspect: number,
  width: number,
  engines: EngineRow[],
]
type EngineRow = [
  label: string,
  goes: number,
  typical: 0 | 1,
  grade: Ride['grade'],
  face: Ride['face'],
  taxWest: number | null,
  taxEast: number | null,
  wears: number,
  /** Its own drawing, where it is not the one of its shape. */
  look?: string,
]

/** A model with a ride for each engine of each shape, in the catalogue's own order. */
export interface Entry {
  model: CatalogueModel
  rides: Ride[][]
}

export function pack(entries: Entry[], makes: Catalogue['makes']): Packed {
  const wears: Ride['wears'][] = []
  const known = new Map<string, number>()
  const wearsAt = (ride: Ride): number => {
    const key = JSON.stringify(ride.wears)
    const at = known.get(key) ?? wears.push(ride.wears) - 1
    known.set(key, at)
    return at
  }
  const models = entries.map(({ model, rides }): Row => {
    const any = rides[0]?.[0] as Ride
    return [
      model.id,
      makes.findIndex((m) => m.id === model.make),
      model.name,
      model.alias ?? '',
      any.paint,
      any.plate,
      model.gens.map((gen, i): ShapeRow => {
        const fits = rides[i] as Ride[]
        const { look, drawing, aspect, width } = fits[0] as Ride
        return [
          gen.from,
          gen.to ?? null,
          look,
          drawing,
          aspect,
          width,
          fits.map(
            (ride): EngineRow => [
              ride.engine,
              ride.goes,
              ride.typical ? 1 : 0,
              ride.grade,
              ride.face,
              ride.tax.peninsular,
              ride.tax.sarawak,
              wearsAt(ride),
              ...(ride.look === look ? ([] as const) : ([ride.look] as const)),
            ],
          ),
        ]
      }),
    ]
  })
  return { makes, wears, models }
}

export interface Listed {
  /** What `searchModels` looks through, which is a catalogue with only what it reads. */
  catalogue: Catalogue
  /** The years to choose from, newest first. None when they are all one shape. */
  years(id: string, thisYear: number): number[]
  /** The engines sold in a year, commonest first. */
  engines(id: string, year: number): string[]
  /** As it was in a year, with the engine asked for or else the first. */
  ride(id: string, year: number, engine?: string | null): Ride
  /** One model packed by itself, for the browser to keep. */
  only(id: string): Packed
}

/** Where to begin, as in the app: most people looking have one a few years old. */
export const usualYear = (years: readonly number[]): number | undefined =>
  years[Math.min(years.length - 1, 3)]

/** Later than any year, for a model as it is sold now or was last. */
export const NEWEST = 2100

export function unpack(packed: Packed): Listed {
  const rides = new Map<string, Ride[]>()
  const models = packed.models.map((row, rank): CatalogueModel => {
    const [id, at, name, alias, paint, plate, shapes] = row
    const make = packed.makes[at]
    const drawn = shapes[0]?.[3] ?? 'hatch'
    const kind = ['kapcai', 'scooter', 'sport'].includes(drawn) ? 'motorcycle' : 'car'
    const gens = shapes.map(([from, to, look, drawing, aspect, width, engines]) => {
      rides.set(
        `${id}/${look}`,
        engines.map(([engine, goes, typical, grade, face, taxWest, taxEast, wears, own]) => ({
          id,
          look: own ?? look,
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
        })),
      )
      return { look, from, to: to ?? undefined, body: drawing } as CatalogueGen
    })
    return {
      id,
      make: make?.id ?? '',
      name,
      alias: alias || undefined,
      kind,
      rank,
      gens,
    } as unknown as CatalogueModel
  })
  const find = (id: string): CatalogueModel => {
    const model = models.find((m) => m.id === id)
    if (!model) throw new Error(`Not listed: ${id}`)
    return model
  }
  const fits = (id: string, year: number) =>
    rides.get(`${id}/${genIn(find(id), year).look}`) as Ride[]
  return {
    catalogue: { makes: packed.makes, models },
    years: (id, thisYear) => (find(id).gens.length > 1 ? yearsOf(find(id), thisYear) : []),
    engines: (id, year) => fits(id, year).map((r) => r.engine),
    ride: (id, year, engine) => {
      const all = fits(id, year)
      return all.find((r) => r.engine === engine) ?? (all[0] as Ride)
    },
    only: (id) => {
      const row = packed.models.find(([its]) => its === id)
      const make = row && packed.makes[row[1]]
      if (!make) throw new Error(`Not listed: ${id}`)
      const [, , ...rest] = row
      return { makes: [make], wears: packed.wears, models: [[id, 0, ...rest]] }
    },
  }
}
