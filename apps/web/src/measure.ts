import { DOCUMENTS } from './legal/names.ts'
import { LANGUAGES } from './site.ts'

/** What is counted on kete.my beside the pages, and what Google Analytics calls it. */
export const NAMES = {
  'Vehicle Tried': 'kete_vehicle_tried',
  'Contact Sent': 'kete_contact_sent',
} as const
export type Event = keyof typeof NAMES

interface Asked {
  doNotTrack?: string | null
  globalPrivacyControl?: boolean
  webdriver?: boolean
  /** The Worker saw the same wish in the request, where some browsers only say it. */
  quiet?: boolean
  userAgent?: string
}

/** Only on the site itself, not for a browser that asks to be left alone, and not for a program. */
export const mayMeasure = (host: string, browser: Asked): boolean =>
  host === 'kete.my' &&
  browser.doNotTrack !== '1' &&
  browser.globalPrivacyControl !== true &&
  !browser.webdriver &&
  !browser.quiet &&
  !/bot|crawl|spider|headless|lighthouse|preview/i.test(browser.userAgent ?? '')

const OURS = new Set(
  LANGUAGES.flatMap((l) =>
    ['', 'contact/', ...DOCUMENTS.map((d) => `${d}/`)].map((p) => `/${l}/${p}`),
  ),
)

/** Where somebody came from: the page if it is one of ours, and otherwise only the site. */
export function sourceOf(referrer: string): string | undefined {
  try {
    const { hostname, origin, pathname } = new URL(referrer)
    return hostname === 'kete.my' && OURS.has(pathname) ? origin + pathname : origin
  } catch {
    return undefined
  }
}

const CAMPAIGN = ['source', 'medium', 'campaign', 'content'] as const
export type Campaign = Partial<Record<(typeof CAMPAIGN)[number], string>>

/**
 * The campaign tags on the link. Anybody can write a link, so only plain tags count, as
 * ours are: `launch-2027`, and never an email address or a sentence.
 */
export function campaignOf(search: string): Campaign {
  const query = new URLSearchParams(search)
  return Object.fromEntries(
    CAMPAIGN.flatMap((part) => {
      const value = query.get(`utm_${part}`)
      return value && /^[a-z][a-z0-9_.-]{0,39}$/i.test(value) ? [[part, value]] : []
    }),
  )
}

const first = (agent: string, names: [RegExp, string][]) =>
  names.find(([pattern]) => pattern.test(agent))?.[1]

/** The browser and the kind of device, in PostHog's words. The order matters: Edge says Chrome too. */
export const deviceOf = (agent: string) => ({
  $browser: first(agent, [
    [/Edg/, 'Microsoft Edge'],
    [/SamsungBrowser/, 'Samsung Internet'],
    [/OPR|Opera/, 'Opera'],
    [/Firefox|FxiOS/, 'Firefox'],
    [/CriOS|Chrome/, 'Chrome'],
    [/Safari/, 'Safari'],
  ]),
  $os: first(agent, [
    [/iPhone|iPad/, 'iOS'],
    [/Android/, 'Android'],
    [/Windows/, 'Windows'],
    [/Mac OS X/, 'Mac OS X'],
    [/Linux/, 'Linux'],
  ]),
  $device_type: /iPad|Android(?!.*Mobile)/.test(agent)
    ? 'Tablet'
    : /Mobi/.test(agent)
      ? 'Mobile'
      : 'Desktop',
})

/** A random id that sorts by time, which is the only kind PostHog takes for a session. */
export function timeId(now = Date.now()): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  for (let i = 0; i < 6; i++) bytes[i] = Math.floor(now / 2 ** (8 * (5 - i))) % 256
  bytes[6] = 0x70 | ((bytes[6] ?? 0) & 0x0f)
  bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f)
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-')
}

export interface Visit {
  visitor: string
  session: string
  /** When it was last heard from. */
  at: number
}
const ID = /^[0-9a-f-]{36}$/

/** The visit this is part of. Half an hour of quiet ends one. */
export function visitOf(stored: string | null, now = Date.now()): Visit {
  let last: Partial<Visit> | null = null
  try {
    last = JSON.parse(stored ?? 'null')
  } catch {
    // Not as we wrote it.
  }
  const known = typeof last?.visitor === 'string' && ID.test(last.visitor) ? last : null
  const going =
    typeof known?.session === 'string' &&
    ID.test(known.session) &&
    typeof known.at === 'number' &&
    Math.abs(now - known.at) < 30 * 60_000
  return {
    visitor: known?.visitor ?? timeId(now),
    session: going ? (known.session as string) : timeId(now),
    at: now,
  }
}
