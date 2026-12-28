import { chargeCostSen, chargeMinutes, energyAddedWh } from './energy.ts'

/**
 * The long drive home.
 *
 * Towns and interchanges joined by stretches of road, each with its distance
 * and toll. The route is the quickest one: by distance alone, KL to Lumut would
 * leave the expressway for two hours of federal road.
 */
export interface Place {
  id: string
  name: string
  state: string
  lat: number
  lon: number
  aliases?: string[]
}

export interface RoadNode {
  id: string
  name: string
  lat: number
  lon: number
}

export interface Edge {
  from: string
  to: string
  highway: string
  highwayName: string
  km: number
  tollSen: number
  oneWay?: boolean
}

export interface RestStop {
  id: string
  name: string
  highway: string
  direction: 'north' | 'south' | 'east' | 'west' | 'both'
  km: number | null
  lat: number
  lon: number
  type: 'rnr' | 'layby' | 'obr'
  petrol?: string[] | null
  ev?: boolean | null
  surau?: boolean | null
  toilet?: boolean | null
  food?: boolean | null
}

export interface Highways {
  places: Place[]
  nodes: RoadNode[]
  edges: Edge[]
  stops: RestStop[]
}

export interface RouteStop {
  stop: RestStop
  /** Distance from the start of the trip. */
  atKm: number
}

export interface Route {
  km: number
  /** Driving time without stops. */
  hours: number
  tollSen: number
  /** The expressways used, in order, without repeats. */
  highways: string[]
  edges: Edge[]
  stops: RouteStop[]
}

/** Expressways carry an E-number. Everything else is driven at about 65 km/h, not 100. */
const isExpressway = (edge: Edge) => /^E\d/.test(edge.highway)
const hours = (edge: Edge) => edge.km / (isExpressway(edge) ? 100 : 65)

const toRad = (deg: number) => (deg * Math.PI) / 180

export function distanceKm(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
): number {
  const dLat = toRad(b.lat - a.lat)
  const dLon = toRad(b.lon - a.lon)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function findRoute(map: Highways, fromId: string, toId: string): Route | null {
  if (fromId === toId) return null
  const points = new Map<string, { lat: number; lon: number }>()
  for (const place of map.places) points.set(place.id, place)
  for (const node of map.nodes) points.set(node.id, node)
  const links = new Map<string, { to: string; edge: Edge }[]>()
  const link = (from: string, to: string, edge: Edge) => {
    const list = links.get(from) ?? []
    list.push({ to, edge })
    links.set(from, list)
  }
  for (const edge of map.edges) {
    link(edge.from, edge.to, edge)
    if (!edge.oneWay) link(edge.to, edge.from, edge)
  }

  const cost = new Map<string, number>([[fromId, 0]])
  const via = new Map<string, { from: string; edge: Edge }>()
  const open = new Set([fromId])
  while (open.size) {
    let current = ''
    let least = Number.POSITIVE_INFINITY
    for (const node of open) {
      const value = cost.get(node) as number
      if (value < least) {
        least = value
        current = node
      }
    }
    open.delete(current)
    if (current === toId) break
    for (const { to, edge } of links.get(current) ?? []) {
      const next = least + hours(edge)
      if (next < (cost.get(to) ?? Number.POSITIVE_INFINITY)) {
        cost.set(to, next)
        via.set(to, { from: current, edge })
        open.add(to)
      }
    }
  }
  if (!via.has(toId)) return null

  const path: { from: string; to: string; edge: Edge }[] = []
  for (let at = toId; at !== fromId; ) {
    const step = via.get(at) as { from: string; edge: Edge }
    path.unshift({ from: step.from, to: at, edge: step.edge })
    at = step.from
  }
  const km = path.reduce((sum, p) => sum + p.edge.km, 0)
  return {
    km: Math.round(km),
    hours: path.reduce((sum, p) => sum + hours(p.edge), 0),
    tollSen: path.reduce((sum, p) => sum + p.edge.tollSen, 0),
    highways: path
      .filter((p) => isExpressway(p.edge))
      .map((p) => p.edge.highway)
      .filter((name, i, list) => list.indexOf(name) === i),
    edges: path.map((p) => p.edge),
    stops: stopsAlong(map.stops, path, points),
  }
}

/**
 * Rest stops passed on the way, on the right side of the road.
 *
 * A stop belongs to a stretch when it lies between its two ends on the same
 * highway. An R&R only serves one carriageway, so the ones across the divider
 * are left out: telling somebody to stop there would be worse than silence.
 */
function stopsAlong(
  stops: readonly RestStop[],
  path: { from: string; to: string; edge: Edge }[],
  points: Map<string, { lat: number; lon: number }>,
): RouteStop[] {
  const found: RouteStop[] = []
  const seen = new Set<string>()
  let travelled = 0
  for (const { from, to, edge } of path) {
    const a = points.get(from)
    const b = points.get(to)
    if (a && b) {
      const straight = distanceKm(a, b)
      for (const stop of stops) {
        if (stop.highway !== edge.highway || seen.has(stop.id)) continue
        const da = distanceKm(a, stop)
        const db = distanceKm(stop, b)
        // Roads bend, so allow the detour through the stop to be a little longer.
        if (da + db > straight * 1.12 + 3) continue
        if (!servesDirection(stop.direction, a, b)) continue
        seen.add(stop.id)
        found.push({ stop, atKm: Math.round(travelled + (da / (da + db || 1)) * edge.km) })
      }
    }
    travelled += edge.km
  }
  return found.sort((x, y) => x.atKm - y.atKm)
}

function servesDirection(
  direction: RestStop['direction'],
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
): boolean {
  switch (direction) {
    case 'north':
      return b.lat > a.lat
    case 'south':
      return b.lat < a.lat
    case 'east':
      return b.lon > a.lon
    case 'west':
      return b.lon < a.lon
    default:
      return true
  }
}

/** Shares a bill so that the shares add back up to it, sen for sen. */
export function splitEvenly(totalSen: number, people: number): number[] {
  if (people <= 0) return []
  const base = Math.floor(totalSen / people)
  const extra = totalSen - base * people
  return Array.from({ length: people }, (_, i) => base + (i < extra ? 1 : 0))
}

export interface ChargeStop {
  stop: RouteStop
  fromPercent: number
  toPercent: number
  energyWh: number
  costSen: number
  minutes: number
}

export interface EvPlan {
  /** Battery left at each rest stop, and at the end. */
  levels: { stop: RouteStop | null; percent: number }[]
  charges: ChargeStop[]
  energySen: number
  estimatedBatteryWh: number | null
  /** False when even the stops with chargers do not get there. */
  reaches: boolean
}

/**
 * Where an EV has to stop on the way, holding back a reserve and charging to
 * 80%, because the last fifth takes as long as the rest.
 */
export function planEv(input: {
  route: Route
  startPercent: number
  batteryWh: number | null
  peakKw?: number
  homeSen: number
  dcSen: number
  kmPerKwh: number
  reservePercent?: number
}): EvPlan {
  const reserve = input.reservePercent ?? 15
  const batteryWh = input.batteryWh || 50_000
  const peakKw = Math.min(input.peakKw ?? 60, 100)
  const percentPerKm = 100 / ((batteryWh / 1000) * input.kmPerKwh)
  const chargers = input.route.stops.filter((s) => s.stop.ev)
  const charges: ChargeStop[] = []
  const levels: EvPlan['levels'] = []
  let percent = input.startPercent
  let atKm = 0
  let reaches = true
  for (const stop of input.route.stops) {
    percent -= (stop.atKm - atKm) * percentPerKm
    atKm = stop.atKm
    if (percent < 0) reaches = false
    if (chargers.includes(stop)) {
      const next = chargers.find((c) => c.atKm > stop.atKm)
      const need = ((next?.atKm ?? input.route.km) - atKm) * percentPerKm
      if (percent - need < reserve && percent < 78) {
        const from = Math.max(0, Math.round(percent))
        const to = 80
        const energyWh = energyAddedWh(from, to, batteryWh)
        charges.push({
          stop,
          fromPercent: from,
          toPercent: to,
          energyWh,
          costSen: chargeCostSen(energyWh, input.dcSen),
          minutes: chargeMinutes(from, to, batteryWh, peakKw, true),
        })
        percent = to
      }
    }
    levels.push({ stop, percent: Math.max(0, Math.round(percent)) })
  }
  percent -= (input.route.km - atKm) * percentPerKm
  if (percent < 0) reaches = false
  levels.push({ stop: null, percent: Math.max(0, Math.round(percent)) })
  const fastWh = charges.reduce((sum, c) => sum + c.energyWh, 0)
  const fastSen = charges.reduce((sum, c) => sum + c.costSen, 0)
  const homeWh = Math.max(0, Math.round((input.route.km * 1000) / input.kmPerKwh) - fastWh)
  return {
    levels,
    charges,
    reaches,
    estimatedBatteryWh: input.batteryWh ? null : batteryWh,
    energySen: fastSen + chargeCostSen(homeWh, input.homeSen),
  }
}
