import type { Catalogue, CatalogueEngine, CatalogueGen, CatalogueModel } from './reference.ts'
import type { Body, VehicleKind } from './schema.ts'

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
