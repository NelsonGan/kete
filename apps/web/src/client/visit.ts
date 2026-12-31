import type { PostHog } from 'posthog-js/dist/module.slim.no-external'
import { cleaned, type Event, mayMeasure, NAMES, sourceOf } from '../measure.ts'

/**
 * Counts visits in PostHog and Google Analytics: which page, where from, and the few
 * things in `Event`. Never what was typed or which vehicle was tried. Both wait until the
 * page has settled, and neither loads for a browser that asks not to be tracked.
 */

/** Both are public: every visitor's browser sends them. PostHog's project is the app's. */
const POSTHOG = 'phc_xHUxnkJaeVt9zbSQMTJd9YYp9Ui2jzCPjGS9iMEdTda6'
const GOOGLE = 'G-JRY6V7KF4Y'

/** What Google calls each part of a campaign link. */
const CAMPAIGN: Record<string, string> = {
  utm_source: 'campaign_source',
  utm_medium: 'campaign_medium',
  utm_campaign: 'campaign_name',
  utm_content: 'campaign_content',
  utm_term: 'campaign_term',
  utm_id: 'campaign_id',
}

const here = () => location.origin + location.pathname
const waiting: ((posthog: PostHog) => void)[] = []
let posthog: PostHog | null = null
const measured = mayMeasure(location.hostname, navigator)

const layer: unknown[] = []
Object.assign(window, { dataLayer: layer })
/** Google reads the arguments object itself, and not a copy of it as an array. */
function gtag(..._: unknown[]): void {
  // biome-ignore lint/complexity/noArguments: see above
  layer.push(arguments)
}

export function count(event: Event): void {
  if (!measured) return
  const send = (client: PostHog) => client.capture(event)
  if (posthog) send(posthog)
  else waiting.push(send)
  gtag('event', NAMES[event])
}

async function startPostHog(): Promise<void> {
  const { default: client } = await import('posthog-js/dist/module.slim.no-external')
  client.init(POSTHOG, {
    api_host: 'https://us.i.posthog.com',
    // Nobody is ever identified here, so no profile is made of them.
    person_profiles: 'identified_only',
    persistence: 'localStorage',
    autocapture: false,
    rageclick: false,
    capture_dead_clicks: false,
    capture_heatmaps: false,
    capture_performance: false,
    capture_exceptions: false,
    disable_session_recording: true,
    disable_surveys: true,
    advanced_disable_flags: true,
    before_send: cleaned,
  })
  posthog = client
  for (const send of waiting.splice(0)) send(client)
}

function startGoogle(): void {
  const script = document.createElement('script')
  script.async = true
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GOOGLE}`
  document.head.append(script)
}

if (measured) {
  gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  })
  // Set for every event, before the tag reads the address itself with all that follows `?`.
  gtag('set', {
    page_location: here(),
    page_referrer: sourceOf(document.referrer) ?? '',
    ...Object.fromEntries(
      [...new URLSearchParams(location.search)]
        .filter(([key]) => /^utm_(source|medium|campaign|content|term|id)$/.test(key))
        .map(([key, value]) => [CAMPAIGN[key] ?? key, value.slice(0, 100)]),
    ),
  })
  gtag('js', new Date())
  gtag('config', GOOGLE, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    cookie_flags: 'SameSite=Lax;Secure',
  })
  const start = () => {
    startGoogle()
    // Blocked, or offline. The page does not need it.
    startPostHog().catch(() => {})
  }
  const settled = () =>
    'requestIdleCallback' in window
      ? requestIdleCallback(start, { timeout: 3_000 })
      : setTimeout(start, 1_000)
  if (document.readyState === 'complete') settled()
  else addEventListener('load', settled, { once: true })
}
