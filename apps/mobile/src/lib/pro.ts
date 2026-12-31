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
  'other',
] as const
export type ProFrom = (typeof FROM)[number]

export const proScreen = (from: ProFrom) => `/settings/pro?from=${from}` as const

/** A link from outside can say anything. */
export const readFrom = (value: unknown): ProFrom => FROM.find((f) => f === value) ?? 'other'
