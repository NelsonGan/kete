import type { ServicePrices } from '@kete/shared'
import servicePricesJson from './service-prices.json' with { type: 'json' }

/** What makers publish for servicing their own cars. Read only by the app. */
export const servicePrices = servicePricesJson as unknown as ServicePrices
