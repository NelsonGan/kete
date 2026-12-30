import { FACES, type Face, GRADES, type Grade } from './schema.ts'

/** Every home screen widget, in the order the app lists them. */
export const WIDGETS = [
  'dial',
  'next',
  'month',
  'car',
  'tank',
  'odometer',
  'prices',
  'parked',
  'log',
] as const
export type WidgetKind = (typeof WIDGETS)[number]

/** The rest come with Pro. */
export const FREE_WIDGETS: readonly WidgetKind[] = ['dial', 'next']
export const lockedWidgets = (pro: boolean): WidgetKind[] =>
  pro ? [] : WIDGETS.filter((kind) => !FREE_WIDGETS.includes(kind))

/** What a widget is drawn on: a plain card, the vehicle's own dial colour, or one of them. */
export const WIDGET_GROUNDS = ['card', 'vehicle', ...FACES] as const
export type WidgetGround = 'card' | 'vehicle' | Face

/** What a button on the logging widget opens. `fuel` is charging for an EV. */
export const WIDGET_ACTIONS = [
  'fuel',
  'toll',
  'care',
  'odometer',
  'park',
  'wash',
  'scan',
  'cover',
] as const
export type WidgetAction = (typeof WIDGET_ACTIONS)[number]
export const WIDGET_BUTTONS = 4

const SHOWS = {
  dial: ['first', 'range'],
  next: ['first', 'care', 'cover'],
  month: ['ticks', 'receipt'],
  car: ['gauge', 'odometer', 'none'],
  tank: ['distance', 'amount'],
  odometer: ['total', 'month'],
} as const
export const widgetShows = SHOWS

interface Look {
  ground: WidgetGround
  /** Null follows the app. */
  vehicle: string | null
}
type Showing<K extends keyof typeof SHOWS> = Look & { show: (typeof SHOWS)[K][number] }

/** How this phone wants each widget. */
export interface WidgetPrefs {
  dial: Showing<'dial'>
  next: Showing<'next'>
  month: Showing<'month'>
  /** `turn` in degrees: 0 is side on, 90 is the nose. */
  car: Showing<'car'> & { turn: number }
  tank: Showing<'tank'>
  odometer: Showing<'odometer'>
  prices: Look & { grade: Grade | 'own' }
  parked: Look
  log: Look & { actions: WidgetAction[] }
}

const TURN = 40
/** Close enough together that one picture serves them all. */
const TURN_STEP = 5

/** Any turn, brought back into one circle and onto a step. */
export function widgetTurn(degrees: number): number {
  const turn = Math.round(degrees / TURN_STEP) * TURN_STEP
  return (((turn % 360) + 540) % 360) - 180
}

const one = <T>(all: readonly T[], value: unknown, otherwise: T): T =>
  all.includes(value as T) ? (value as T) : otherwise

/** What was kept, with anything missing or no longer offered back to how it came. */
export function widgetPrefs(stored: unknown): WidgetPrefs {
  const kept = (stored && typeof stored === 'object' ? stored : {}) as Record<string, unknown>
  const of = (kind: WidgetKind) =>
    (kept[kind] && typeof kept[kind] === 'object' ? kept[kind] : {}) as Record<string, unknown>
  const look = (kind: WidgetKind, ground: WidgetGround): Look => {
    const { ground: chosen, vehicle } = of(kind)
    return {
      ground: one<WidgetGround>(WIDGET_GROUNDS, chosen, ground),
      vehicle: typeof vehicle === 'string' ? vehicle : null,
    }
  }
  const showing = <K extends keyof typeof SHOWS>(kind: K, ground: WidgetGround): Showing<K> => ({
    ...look(kind, ground),
    show: one<(typeof SHOWS)[K][number]>(SHOWS[kind], of(kind).show, SHOWS[kind][0]),
  })
  const { turn } = of('car')
  const { actions } = of('log')
  const picked = Array.isArray(actions)
    ? WIDGET_ACTIONS.filter((action) => actions.includes(action))
    : []
  return {
    dial: showing('dial', 'vehicle'),
    next: showing('next', 'card'),
    month: showing('month', 'card'),
    car: {
      ...showing('car', 'vehicle'),
      turn: typeof turn === 'number' && Number.isFinite(turn) ? widgetTurn(turn) : TURN,
    },
    tank: showing('tank', 'card'),
    odometer: showing('odometer', 'malam'),
    prices: {
      ...look('prices', 'malam'),
      grade: one<Grade | 'own'>(['own', ...GRADES], of('prices').grade, 'own'),
    },
    parked: look('parked', 'card'),
    log: {
      ...look('log', 'card'),
      actions: picked.length === WIDGET_BUTTONS ? picked : WIDGET_ACTIONS.slice(0, WIDGET_BUTTONS),
    },
  }
}
