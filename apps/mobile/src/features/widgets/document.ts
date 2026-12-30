import {
  type CostGroup,
  type Face,
  lockedWidgets,
  WIDGETS,
  type WidgetAction,
  type WidgetPrefs,
  type WidgetSnapshot,
} from '@kete/shared'
import { colors, facePalette, groupTile, type Scheme } from '@/theme/tokens'
import { icons } from '@/ui/icons.generated'

/** `#AARRGGBB`, the one spelling both Swift and Kotlin are given to read. */
export function argb(color: string): string {
  const parts = color.match(/^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/)
  if (!parts) return `#FF${color.slice(1).toUpperCase()}`
  const [r, g, b, a] = parts.slice(1).map(Number) as [number, number, number, number]
  const hex = [Math.round(a * 255), r, g, b].map((n) => n.toString(16).padStart(2, '0'))
  return `#${hex.join('').toUpperCase()}`
}

const each = <T extends Record<string, string>>(all: T) =>
  Object.fromEntries(Object.entries(all).map(([name, color]) => [name, argb(color)])) as T

function cardColors(scheme: Scheme) {
  const c = colors[scheme]
  return each({
    card: c.card,
    ink: c.ink,
    ink2: c.ink2,
    tick: c.tick,
    off: c['tick-off'],
    late: c.bad,
    lateTint: c['bad-tint'],
    soon: c['yellow-text'],
    soonTint: c['yellow-tint'],
    later: c.ink2,
    laterTint: c.inset,
    fuel: c.fuel,
    toll: c.toll,
    care: c.care,
    cover: c.cover,
    wash: c.wash,
    other: c.other,
    paper: c.paper,
    paperInk: c['paper-ink'],
    paperInk2: c['paper-ink2'],
    ...tiles,
  })
}

/** `careTile` and `careInk`, for each of the five and the rest. */
const tiles: Record<string, string> = Object.fromEntries(
  Object.entries(groupTile).flatMap(([group, { background, ink }]) => [
    [`${group}Tile`, background],
    [`${group}Ink`, ink],
  ]),
)

/** A plain card, said the way a dial's face is, so a widget is drawn one way on both. */
function cardFace(scheme: Scheme) {
  const c = colors[scheme]
  return each({ panel: c.card, ink: c.ink, ink2: c.ink2, on: c.tick, off: c['tick-off'] })
}

function faceColors(face: Face, scheme: Scheme) {
  const { panel, ink, ink2, on, off } = facePalette(face, scheme)
  return each({ panel, ink, ink2, on, off })
}

const both = <T>(of: (scheme: Scheme) => T) => ({ light: of('light'), dark: of('dark') })

/** As paths, which both sides can draw, so no icon is kept in three places. */
const ICONS: Record<CostGroup | WidgetAction | 'charge' | 'lock', string> = {
  fuel: icons['gas-pump-fill'],
  charge: icons['lightning-fill'],
  toll: icons['road-horizon-fill'],
  care: icons['wrench-fill'],
  cover: icons['shield-check-fill'],
  wash: icons['drop-fill'],
  other: icons['tag-fill'],
  odometer: icons['gauge-fill'],
  park: icons['map-pin-fill'],
  scan: icons['scan-fill'],
  lock: icons['lock-simple-fill'],
}

/** The file for each view of a vehicle, by the name it has beside the document. */
export type VehiclePictures = Partial<Record<'side' | 'turned' | 'top', string>>

/**
 * The snapshot with everything a widget cannot look up: its colours, day and night, so
 * they are written down once, in `theme/tokens.ts`, the icons, the pictures of each
 * vehicle and how this phone wants each widget. All of it follows an update to the app
 * without a new build.
 */
export function widgetDocument(
  snapshot: WidgetSnapshot,
  {
    prefs,
    pro,
    pictures = {},
  }: { prefs: WidgetPrefs; pro: boolean; pictures?: Record<string, VehiclePictures> },
): string {
  const grounds = WIDGETS.map((kind) => prefs[kind].ground)
  const faces = [...new Set([...snapshot.vehicles.map((v) => v.face), ...grounds])].filter(
    (face): face is Face => face !== 'card' && face !== 'vehicle',
  )
  return JSON.stringify({
    ...snapshot,
    vehicles: snapshot.vehicles.map((v) => ({ ...v, pictures: pictures[v.id] ?? {} })),
    colors: both(cardColors),
    faces: {
      card: both(cardFace),
      ...Object.fromEntries(faces.map((face) => [face, both((s) => faceColors(face, s))])),
    },
    icons: ICONS,
    looks: Object.fromEntries(
      WIDGETS.map((kind) => {
        const { ground, vehicle } = prefs[kind]
        return [
          kind,
          { ground, vehicle, receipt: kind === 'month' && prefs.month.show === 'receipt' },
        ]
      }),
    ),
    locked: lockedWidgets(pro),
  })
}
