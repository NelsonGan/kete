import type { StyleSpecification } from '@maplibre/maplibre-react-native'
import { env } from '@/lib/env'
import { mapColors, type Scheme } from '@/theme'

/**
 * The map in the app's own greys, drawn from our own copy of OpenStreetMap. Only
 * what helps somebody find a petrol station: land, water, parks, roads and names.
 */
export function mapStyle(scheme: Scheme): StyleSpecification {
  const c = mapColors[scheme]
  const width = (stops: [number, number][]) =>
    ['interpolate', ['exponential', 1.6], ['zoom'], ...stops.flat()] as unknown as number
  const roads = (kinds: string[]) =>
    ['in', ['get', 'kind'], ['literal', kinds]] as unknown as boolean
  const line = (
    id: string,
    kinds: string[],
    stops: [number, number][],
    casing: number,
    minzoom: number,
  ) => [
    {
      id: `${id}-casing`,
      type: 'line' as const,
      source: 'map',
      'source-layer': 'roads',
      minzoom,
      filter: roads(kinds) as never,
      layout: { 'line-cap': 'round' as const, 'line-join': 'round' as const },
      paint: {
        'line-color': c.casing,
        'line-width': width(stops.map(([z, w]) => [z, w + casing])),
      },
    },
    {
      id,
      type: 'line' as const,
      source: 'map',
      'source-layer': 'roads',
      minzoom,
      filter: roads(kinds) as never,
      layout: { 'line-cap': 'round' as const, 'line-join': 'round' as const },
      paint: { 'line-color': c.road, 'line-width': width(stops) },
    },
  ]
  return {
    version: 8,
    glyphs: `${env.apiUrl}/map/fonts/{fontstack}/{range}.pbf`,
    sources: {
      map: {
        type: 'vector',
        tiles: [`${env.apiUrl}/tiles/{z}/{x}/{y}.mvt`],
        maxzoom: 14,
        attribution: '© OpenStreetMap',
      },
    },
    layers: [
      { id: 'sea', type: 'background', paint: { 'background-color': c.water } },
      {
        id: 'land',
        type: 'fill',
        source: 'map',
        'source-layer': 'earth',
        paint: { 'fill-color': c.ground },
      },
      {
        id: 'parks',
        type: 'fill',
        source: 'map',
        'source-layer': 'landuse',
        filter: [
          'in',
          ['get', 'kind'],
          [
            'literal',
            [
              'park',
              'forest',
              'wood',
              'nature_reserve',
              'national_park',
              'golf_course',
              'grass',
              'recreation_ground',
              'cemetery',
            ],
          ],
        ] as never,
        paint: { 'fill-color': c.park, 'fill-opacity': 0.75 },
      },
      {
        id: 'water',
        type: 'fill',
        source: 'map',
        'source-layer': 'water',
        paint: { 'fill-color': c.water },
      },
      {
        id: 'buildings',
        type: 'fill',
        source: 'map',
        'source-layer': 'buildings',
        minzoom: 15,
        paint: { 'fill-color': c.building },
      },
      ...line(
        'small',
        ['minor_road', 'other'],
        [
          [12, 0.4],
          [14, 2],
          [17, 11],
        ],
        1.4,
        12,
      ),
      ...line(
        'main',
        ['major_road'],
        [
          [8, 0.6],
          [12, 2.4],
          [15, 7],
          [17, 17],
        ],
        1.8,
        7,
      ),
      ...line(
        'highway',
        ['highway'],
        [
          [5, 0.8],
          [10, 2.6],
          [14, 8],
          [17, 20],
        ],
        2.2,
        5,
      ),
      {
        id: 'road-names',
        type: 'symbol',
        source: 'map',
        'source-layer': 'roads',
        minzoom: 13,
        layout: {
          'symbol-placement': 'line',
          'text-field': ['get', 'name'] as never,
          'text-font': ['Noto Sans Regular'],
          'text-size': 11.5,
        },
        paint: { 'text-color': c.label, 'text-halo-color': c.ground, 'text-halo-width': 1.4 },
      },
      {
        id: 'towns',
        type: 'symbol',
        source: 'map',
        'source-layer': 'places',
        filter: [
          'in',
          ['get', 'kind'],
          ['literal', ['locality', 'neighbourhood', 'macrohood', 'region']],
        ] as never,
        layout: {
          'text-field': ['get', 'name'] as never,
          'text-font': ['Noto Sans Medium'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 6, 11, 14, 14] as never,
          'text-max-width': 8,
        },
        paint: { 'text-color': c.label, 'text-halo-color': c.ground, 'text-halo-width': 1.6 },
      },
    ],
  }
}
