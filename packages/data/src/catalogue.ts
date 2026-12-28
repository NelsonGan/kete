import type { CatalogueVehicle } from '@kete/shared'
import vehiclesJson from './vehicles.json' with { type: 'json' }

/** Every vehicle the app can fill in by itself, commonest first. */
export const vehicles = vehiclesJson as CatalogueVehicle[]
