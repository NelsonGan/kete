/** What is counted on kete.my beside the pages, and what Google Analytics calls it. */
export const NAMES = {
  'Vehicle Tried': 'kete_vehicle_tried',
  'Contact Sent': 'kete_contact_sent',
} as const
export type Event = keyof typeof NAMES

interface Asked {
  doNotTrack?: string | null
  globalPrivacyControl?: boolean
}

/** Only on the site itself, and not for a browser that asks to be left alone. */
export const mayMeasure = (host: string, browser: Asked): boolean =>
  host === 'kete.my' && browser.doNotTrack !== '1' && browser.globalPrivacyControl !== true

/** An address without what follows `?` or `#`. */
function bare(value: unknown): string | undefined {
  try {
    const { origin, pathname } = new URL(String(value))
    return origin + pathname
  } catch {
    return undefined
  }
}

/** Where somebody came from: the page if it is ours, and only the site if it is not. */
export function sourceOf(value: unknown): string | undefined {
  try {
    const { hostname, origin } = new URL(String(value))
    return hostname === 'kete.my' ? bare(value) : origin
  } catch {
    return undefined
  }
}

const PAGE = /^\$(?:initial_|session_entry_|prev_pageview_)?(?:current_)?url$/
const SOURCE = /^\$(?:initial_|session_entry_)?referrer$/
/** What an advertiser puts on a link to know one person's click from another's. */
const CLICK =
  /^\$?(?:initial_|session_entry_)?(?:gclid|gclsrc|gad_source|gbraid|wbraid|dclid|fbclid|msclkid|ttclid|twclid|li_fat_id|igshid|igsh|mc_cid|rdt_cid|epik|qclid|sccid|irclid|_kx)$/

function clean(properties: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(properties).flatMap(([key, value]) => {
      if (CLICK.test(key)) return []
      if (PAGE.test(key)) return [[key, bare(value)]]
      if (SOURCE.test(key)) return [[key, value === '$direct' ? value : sourceOf(value)]]
      if ((key === '$set' || key === '$set_once') && value && typeof value === 'object')
        return [[key, clean(value as Record<string, unknown>)]]
      return [[key, value]]
    }),
  )
}

/** PostHog's own idea of an event, without what a link can carry about one person. */
export const cleaned = <T extends { properties?: Record<string, unknown> }>(
  event: T | null,
): T | null => (event?.properties ? { ...event, properties: clean(event.properties) } : event)
