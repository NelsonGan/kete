import type { Vehicle } from '@kete/shared'

/**
 * The vehicles whose place changes when some of them are put in a new order.
 *
 * `ids` is one kind, since the garage shows cars above motorcycles. They share out the
 * places they already had, and everything else in `all` stays where it is.
 */
export function arrange(all: readonly Vehicle[], ids: readonly string[]): Vehicle[] {
  const byId = new Map(all.map((v) => [v.id, v]))
  // One of them may have been sold on another phone while it was being dragged.
  const moved = ids.flatMap((id) => byId.get(id) ?? [])
  const moving = new Set(moved.map((v) => v.id))
  let next = 0
  return all
    .map((v) => (moving.has(v.id) ? (moved[next++] ?? v) : v))
    .flatMap((v, sort) => (v.sort === sort ? [] : [{ ...v, sort }]))
}
