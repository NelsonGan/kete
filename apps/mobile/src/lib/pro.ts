import { type Custom, checkCustom, type Vehicle } from '@kete/shared'

/** What led to the Pro screen, so it can be seen which of them sells it. */
const FROM = [
  'first',
  'dash',
  'settings',
  'vehicles',
  'scan',
  'family',
  'widgets',
  'export',
  'claims',
  'logbook',
  'studio',
  'trial',
  'other',
] as const
export type ProFrom = (typeof FROM)[number]

export const proScreen = (from: ProFrom) => `/settings/pro?from=${from}` as const

/** A link from outside can say anything. */
export const readFrom = (value: unknown): ProFrom => FROM.find((f) => f === value) ?? 'other'

/** From the studio, taking along what is being tried, to show what would be kept. */
export const proScreenTrying = ({ id, paint, custom }: Pick<Vehicle, 'id' | 'paint' | 'custom'>) =>
  ({
    pathname: '/settings/pro',
    params: { from: 'studio', vehicle: id, paint, custom: JSON.stringify(custom) },
  }) as const

export function readTried(
  params: Partial<Record<string, unknown>>,
): { id: string; coat: Pick<Vehicle, 'paint' | 'custom'> } | null {
  const { vehicle, paint, custom } = params
  if (typeof vehicle !== 'string' || typeof paint !== 'string' || typeof custom !== 'string')
    return null
  if (!/^#[0-9A-F]{6}$/.test(paint)) return null
  try {
    const look = checkCustom(JSON.parse(custom)) as Custom | null
    return look && { id: vehicle, coat: { paint, custom: look } }
  } catch {
    return null
  }
}
