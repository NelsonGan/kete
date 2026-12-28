import type { Face, WidgetSnapshot } from '@kete/shared'
import { getWidgetsModule } from '@modules/kete-widgets'
import { colors, facePalette, groupTile, type Scheme } from '@/theme/tokens'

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
    careTile: groupTile.care.background,
    careInk: groupTile.care.ink,
    coverTile: groupTile.cover.background,
    coverInk: groupTile.cover.ink,
  })
}

function faceColors(face: Face, scheme: Scheme) {
  const { panel, ink, ink2, on, off } = facePalette(face, scheme)
  return each({ panel, ink, ink2, on, off })
}

const both = <T>(of: (scheme: Scheme) => T) => ({ light: of('light'), dark: of('dark') })

/**
 * The snapshot with its colours, day and night, so they are written down once, in
 * `theme/tokens.ts`, and the widgets follow a change to them without a new build.
 */
export function widgetDocument(snapshot: WidgetSnapshot): string {
  const faces = [...new Set(snapshot.vehicles.map((v) => v.face))]
  return JSON.stringify({
    ...snapshot,
    colors: both(cardColors),
    faces: Object.fromEntries(faces.map((face) => [face, both((s) => faceColors(face, s))])),
  })
}

let written: string | null = null

/** Redraws the widgets, unless they already show exactly this. */
export function publishWidgets(snapshot: WidgetSnapshot): void {
  const document = widgetDocument(snapshot)
  if (document === written) return
  getWidgetsModule()?.setSnapshot(document)
  written = document
}

/** The next person to sign in on this phone must not find somebody else's car. */
export function clearWidgets(): void {
  getWidgetsModule()?.clearSnapshot()
  written = null
}
