import { formatPlate } from '@kete/shared'
import { type Listed, type Packed, unpack } from '../list.ts'
import { KEPT } from '../page/hold.ts'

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

const KEY = KEPT
/** Apart from the choice, so that a full storage loses only this. */
const SHOWN = 'kete.shown'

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

/** The vehicle as it was last drawn, side on. */
export interface Drawn {
  /** All that was chosen, the plate too: for anything else it is the wrong picture. */
  of: string
  aspect: number
  src: string
}
/** What puts the kept car on the page at once, before anything is fetched. */
export interface Shown {
  /** The list its figures came from, which has another address when they change. */
  list: string
  packed: Packed
  drawn?: Drawn
}

const isYear = (year: unknown) =>
  Number.isInteger(year) && Number(year) > 1900 && Number(year) < 2200
const isAmount = (value: unknown) => typeof value === 'number' && value > 0
const isCount = (value: unknown) => value == null || (typeof value === 'number' && value >= 0)
/** The years are counted through and the rest is worked with, so neither can be nonsense. */
const isText = (...values: unknown[]) => values.every((value) => typeof value === 'string')
type Row = Packed['models'][number]
const isModel = ([id, make, name, alias, paint, plate, shapes]: Row, packed: Packed) =>
  isText(id, name, alias, paint, plate, packed.makes[make]?.id, packed.makes[make]?.name) &&
  shapes.length > 0 &&
  shapes.every((shape) => isShape(shape, packed.wears))
const isShape = (
  [from, to, look, drawing, aspect, width, engines]: Row[6][number],
  wears: Packed['wears'],
) =>
  isText(look, drawing) &&
  isYear(from) &&
  (to === null || isYear(to)) &&
  isAmount(aspect) &&
  isAmount(width) &&
  engines.length > 0 &&
  engines.every(
    ([label, goes, , grade, face, west, east, worn]) =>
      isText(label, grade ?? '', face) &&
      isAmount(goes) &&
      isCount(west) &&
      isCount(east) &&
      Number.isInteger(worn) &&
      wears[worn]?.every(isWear),
  )
const isWear = (wear: Packed['wears'][number][number]) =>
  typeof wear.item === 'string' && isCount(wear.every_km) && isCount(wear.every_months)

/** The car's own figures and picture. Nothing when they are not of this car, or not sound. */
export function recallShown(
  car: SavedCar,
  from: () => Storage = () => localStorage,
): (Omit<Shown, 'packed'> & { from: Listed }) | null {
  try {
    const { list, packed, drawn } = JSON.parse(from().getItem(SHOWN) ?? 'null') as Shown
    const listed = unpack(packed)
    if (!packed.models.every((row) => isModel(row, packed))) return null
    // Throws when it is another car's.
    listed.ride(car.id, car.year, car.engine)
    const sound =
      typeof drawn?.of === 'string' && drawn.aspect > 0 && /^data:image\//.test(drawn.src)
    return { list: String(list), from: listed, drawn: sound ? drawn : undefined }
  } catch {
    return null
  }
}

export function keepShown(shown: Shown, at: () => Storage = () => localStorage) {
  try {
    at().setItem(SHOWN, JSON.stringify(shown))
  } catch {
    // The car comes back all the same, only later.
  }
}
