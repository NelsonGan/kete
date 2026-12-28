import type { Highways } from '@kete/shared'
import highwaysJson from './highways.json' with { type: 'json' }

export const highways = highwaysJson as Highways
