import type { Catalogue, CatalogueEngine, CatalogueGen, CatalogueModel } from './reference.ts'
import type { Body, Power, Vehicle, VehicleKind } from './schema.ts'

/** One exact vehicle out of the catalogue: which model, which shape, which engine. */
export interface Spec {
  id: string
  make: string
  model: CatalogueModel
  gen: CatalogueGen
  engine: CatalogueEngine
}

/** What a vehicle remembers of where its figures came from. */
export const specId = (gen: CatalogueGen, engine: CatalogueEngine): string =>
  `${gen.look}/${engine.label}`.slice(0, 80)

/** The drawing of one exact vehicle. */
export const lookOf = (gen: CatalogueGen, engine: CatalogueEngine): string =>
  engine.look ?? gen.look

const makeName = (catalogue: Catalogue, id: string) =>
  catalogue.makes.find((m) => m.id === id)?.name ?? id

export function specOf(
  catalogue: Catalogue,
  model: CatalogueModel,
  gen: CatalogueGen,
  engine: CatalogueEngine,
): Spec {
  return { id: specId(gen, engine), make: makeName(catalogue, model.make), model, gen, engine }
}

/** Null for a vehicle typed in by hand, and for one an update has since renamed. */
export function findSpec(catalogue: Catalogue, id: string): Spec | null {
  const look = id.split('/')[0] as string
  for (const model of catalogue.models) {
    if (!look.startsWith(model.id)) continue
    const gen = model.gens.find((g) => g.look === look)
    const engine = gen?.engines.find((e) => specId(gen, e) === id) ?? gen?.engines[0]
    if (gen && engine) return specOf(catalogue, model, gen, engine)
  }
  return null
}

const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '')

/**
 * Models for what was typed, commonest first: "myvi", "proton saga", "y15",
 * "emas7". Every word has to be somewhere in the make or the model, and a name
 * that starts with it comes before one that only contains it.
 */
export function searchModels(
  catalogue: Catalogue,
  query: string,
  kind: VehicleKind,
  limit = 40,
): CatalogueModel[] {
  const words = query.trim().split(/\s+/).map(plain).filter(Boolean)
  const all = catalogue.models.filter((m) => m.kind === kind)
  if (!words.length) return all.slice(0, limit)
  const joined = words.join('')
  const scored: { model: CatalogueModel; score: number }[] = []
  for (const model of all) {
    const name = plain(model.name)
    const make = plain(makeName(catalogue, model.make))
    const whole = make + name
    const other = plain(model.alias ?? '')
    const known = (w: string) => name.includes(w) || make.includes(w) || other.includes(w)
    if (!whole.includes(joined) && !words.every(known)) continue
    scored.push({
      model,
      score: name === joined ? 0 : name.startsWith(joined) ? 1 : whole.startsWith(joined) ? 2 : 3,
    })
  }
  return scored
    .sort((a, b) => a.score - b.score || a.model.rank - b.model.rank)
    .slice(0, limit)
    .map((s) => s.model)
}

/**
 * Who makes cars, or motorcycles, commonest first. Motorcycles are ranked but not
 * counted, so theirs go by each make's best model.
 */
export function makesOf(catalogue: Catalogue, kind: VehicleKind): Catalogue['makes'] {
  const seen = new Map<string, { n: number; rank: number }>()
  for (const model of catalogue.models) {
    if (model.kind !== kind) continue
    const make = seen.get(model.make) ?? { n: 0, rank: Number.POSITIVE_INFINITY }
    seen.set(model.make, {
      n: make.n + (model.n ?? 0),
      rank: Math.min(make.rank, model.rank),
    })
  }
  const of = (id: string) => seen.get(id) as { n: number; rank: number }
  return catalogue.makes
    .filter((make) => seen.has(make.id))
    .sort((a, b) => of(b.id).n - of(a.id).n || of(a.id).rank - of(b.id).rank)
}

/** The years a model was sold, newest first. */
export function yearsOf(model: CatalogueModel, thisYear: number): number[] {
  const years = new Set<number>()
  for (const gen of model.gens) {
    for (let y = gen.from; y <= Math.min(gen.to ?? thisYear, thisYear); y += 1) years.add(y)
  }
  return [...years].sort((a, b) => b - a)
}

/** The shape sold in a year. In a changeover year the newer one, and outside them all the nearest. */
export function genIn(model: CatalogueModel, year: number): CatalogueGen {
  const byStart = [...model.gens].sort((a, b) => b.from - a.from)
  const within = byStart.find((g) => g.from <= year && (g.to === undefined || g.to >= year))
  if (within) return within
  const away = (g: CatalogueGen) => (year < g.from ? g.from - year : year - (g.to ?? g.from))
  return byStart.reduce((a, b) => (away(b) < away(a) ? b : a))
}

/**
 * For a model nobody has drawn yet, in a shape the plain drawings do not have: a coupe
 * drawn as a sedan is wrong at a glance.
 */
const STAND_INS: Partial<Record<Body, string>> = {
  coupe: 'nissan-fairlady-z-1',
  van: 'toyota-hiace-2',
  wagon: 'volvo-v60-1',
}
const VERSION = /-(\d+)(f(\d*))?$/
/** 3, 3f and 3f2 in the order they were sold. */
const versionOf = (look: string): number => {
  const [, generation, facelift, nth] = VERSION.exec(look) ?? []
  return Number(generation ?? 0) + (facelift ? 0.1 * Number(nth || 1) : 0)
}

/**
 * The look to show for a vehicle: its own when there is a drawing of it, or else the
 * closest other version of the same model. An older Alphard is still an Alphard.
 */
export function drawnLook(
  look: string,
  drawn: Record<string, unknown>,
  body?: Body | null,
): string | null {
  if (look in drawn) return look
  const model = look.replace(VERSION, '')
  let best: string | null = null
  for (const other of Object.keys(drawn)) {
    if (!other.startsWith(`${model}-`) || other.replace(VERSION, '') !== model) continue
    const nearer =
      best === null ||
      Math.abs(versionOf(other) - versionOf(look)) < Math.abs(versionOf(best) - versionOf(look))
    if (nearer) best = other
  }
  const shape = body && STAND_INS[body]
  return best ?? (shape && shape in drawn ? shape : null)
}

/** What the catalogue knows about a vehicle, in the words a vehicle is kept in. */
export function fromSpec({ id, make, model, gen, engine }: Spec, year: number) {
  const { power } = engine
  return {
    make,
    model: model.name,
    year,
    catalogue_id: id,
    body: gen.body,
    look: lookOf(gen, engine) ?? null,
    power,
    grade: power === 'ev' ? null : (engine.grade ?? (power === 'diesel' ? 'diesel' : '95')),
    cc: engine.cc ?? null,
    motor_kw: engine.kw ?? null,
    tank_ml: power === 'ev' ? null : (engine.tank ?? null),
    battery_wh: engine.battery ?? null,
    saloon: engine.saloon ?? null,
  } satisfies Partial<Vehicle>
}

/** The plate and the usual charger go with what a vehicle runs on. */
export const wiring = (
  before: Pick<Vehicle, 'power' | 'ev_plate' | 'charges_at'>,
  power: Power,
) => ({
  power,
  ev_plate: power === 'ev' && (before.power !== 'ev' || before.ev_plate),
  charges_at: power === 'ev' || power === 'phev' ? (before.charges_at ?? 'home') : null,
})

/**
 * A vehicle whose model, year or engine was picked wrong. The catalogue's figures
 * replace its earlier ones, and what the driver set by hand stays while it can still be
 * true: a grade and a road tax class for the same model on the same fuel, a tank until it
 * becomes a hybrid, and a size or a battery for the same engine.
 */
export function corrected<
  T extends Pick<
    Vehicle,
    | 'power'
    | 'ev_plate'
    | 'charges_at'
    | 'grade'
    | 'tank_ml'
    | 'saloon'
    | 'cc'
    | 'motor_kw'
    | 'battery_wh'
  >,
>(vehicle: T, was: Spec | null, next: Spec, year: number): T & ReturnType<typeof fromSpec> {
  const before = was ? fromSpec(was, year) : null
  const after = fromSpec(next, year)
  const burns = (power: Power) => (power === 'ev' || power === 'diesel' ? power : 'petrol')
  const model = was?.model.id === next.model.id
  const fuel = model && burns(was.engine.power) === burns(next.engine.power)
  const power = model && was.engine.power === next.engine.power
  // Another roof is not another engine.
  const roof =
    was?.gen.look === next.gen.look &&
    lookOf(was.gen, was.engine) !== lookOf(next.gen, next.engine) &&
    was.engine.cc === next.engine.cc
  const engine = power && (roof || was.engine.label === next.engine.label)
  const pick = <K extends 'grade' | 'tank_ml' | 'saloon' | 'cc' | 'motor_kw' | 'battery_wh'>(
    key: K,
    same: boolean,
  ) => {
    const mine = vehicle[key] as (typeof after)[K]
    if (same && before && mine !== before[key]) return mine
    // A figure the catalogue lacks is worth keeping from a vehicle that was not listed.
    return after[key] ?? (!was && vehicle.power === after.power ? mine : after[key])
  }
  return {
    ...vehicle,
    ...after,
    ...wiring(vehicle, after.power),
    grade: pick('grade', fuel),
    tank_ml: pick('tank_ml', power),
    saloon: pick('saloon', fuel),
    cc: pick('cc', engine),
    motor_kw: pick('motor_kw', engine),
    battery_wh: pick('battery_wh', engine),
  }
}
