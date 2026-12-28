import type { CareJob, CityToll, Reference, ServicePriceList, WeatherArea } from '@kete/shared'
import careJson from './care.json' with { type: 'json' }
import cityTollsJson from './city-tolls.json' with { type: 'json' }
import referenceJson from './reference.json' with { type: 'json' }
import servicePricesJson from './service-prices.json' with { type: 'json' }
import weatherAreasJson from './weather-areas.json' with { type: 'json' }

/**
 * Facts about Malaysia, built from ../research by `pnpm data:build`.
 *
 * The catalogue and the highways are separate imports (`@kete/data/catalogue`,
 * `@kete/data/highways`), so the Worker does not carry what only the app reads.
 */
export const reference = referenceJson as Reference
export const careJobs = careJson as unknown as CareJob[]
export const servicePrices = servicePricesJson as ServicePriceList[]
export const cityTolls = cityTollsJson as CityToll[]
export const weatherAreas = weatherAreasJson as WeatherArea[]
