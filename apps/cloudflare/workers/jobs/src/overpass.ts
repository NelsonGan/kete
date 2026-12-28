import type { PoiKind } from '@kete/shared'
import { readJson } from './env.ts'

export interface Element {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags: Record<string, string>
}

const filters: Record<PoiKind, string[]> = {
  fuel: ['amenity=fuel'],
  charge: ['amenity=charging_station'],
  wash: ['amenity=car_wash'],
  workshop: [
    'shop=car_repair',
    'shop=motorcycle_repair',
    'craft=car_repair',
    'craft=motorcycle_repair',
    'craft=mechanic',
    'amenity=car_repair',
    'amenity=motorcycle_repair',
    'amenity=vehicle_repair',
  ],
  tyres: ['shop=tyres'],
}

export async function overpass(kind: PoiKind) {
  // Narrow the index scan before testing Malaysia’s exact boundary (relation 2108121).
  const selectors = filters[kind]
    .map((filter) => `nwr[${filter}](0.6,99,7.6,120)(area:3602108121);`)
    .join('')
  const query = `[out:json][timeout:25];(${selectors});out center tags;`
  for (const host of ['overpass-api.de', 'overpass.private.coffee']) {
    try {
      const { remark, elements } = await readJson<{ remark?: string; elements: Element[] }>(
        `https://${host}/api/interpreter?data=${encodeURIComponent(query)}`,
      )
      if (remark || !elements?.length) throw new Error(remark || 'Empty Overpass response')
      return elements
    } catch (error) {
      console.warn(kind, host, error)
    }
  }
  throw new Error(`Both Overpass mirrors failed for ${kind}`)
}
