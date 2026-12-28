import type { Catalogue } from '@kete/shared'
import catalogueJson from './catalogue.json' with { type: 'json' }

/** Every make and model registered in Malaysia, commonest first. */
export const catalogue = catalogueJson as unknown as Catalogue
