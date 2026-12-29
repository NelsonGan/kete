import type { CareJob, CityToll, Reference, WeatherArea } from '@kete/shared'
import careJson from './care.json' with { type: 'json' }
import cityTollsJson from './city-tolls.json' with { type: 'json' }
import referenceJson from './reference.json' with { type: 'json' }
import weatherAreasJson from './weather-areas.json' with { type: 'json' }

/**
 * Facts about Malaysia, built from ../research by `pnpm data:build`.
 *
 * The catalogue, the highways and the makers' service prices are separate imports
 * (`@kete/data/catalogue`, `/highways`, `/service-prices`), so the Worker does not
 * carry what only the app reads.
 */
export const reference = referenceJson as Reference
export const careJobs = careJson as unknown as CareJob[]
export const cityTolls = cityTollsJson as CityToll[]
export const weatherAreas = weatherAreasJson as WeatherArea[]
