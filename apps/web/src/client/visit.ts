import {
  campaignOf,
  deviceOf,
  type Event,
  mayMeasure,
  NAMES,
  sourceOf,
  timeId,
  type Visit,
  visitOf,
} from '../measure.ts'

/**
 * Counts visits in PostHog and Google Analytics: which page, where from, and the few
 * things in `Event`. Never what was typed or which vehicle was tried.
 *
 * PostHog is sent the few fields written here and nothing else. Its own library keeps the
 * whole address in the browser, with whatever a link carries, and weighs ten times the page's
 * script. Nothing here may break the page: every way in is caught.
 */

/** Both are public: every visitor's browser sends them. PostHog's project is the app's. */
const POSTHOG = 'phc_xHUxnkJaeVt9zbSQMTJd9YYp9Ui2jzCPjGS9iMEdTda6'
const GOOGLE = 'G-JRY6V7KF4Y'
const KEY = 'kete.visit'

const quietly = (work: () => void) => {
  try {
    work()
  } catch {
    // Storage, a blocker or an odd browser. The page does not need this.
  }
}
const here = () => location.origin + location.pathname

let measured = false
quietly(() => {
  measured = mayMeasure(location.hostname, {
    doNotTrack: navigator.doNotTrack,
    globalPrivacyControl: (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl,
    webdriver: navigator.webdriver,
    userAgent: navigator.userAgent,
    quiet: document.documentElement.hasAttribute('data-quiet'),
  })
})

let visit: Visit | null = null
/** Whether the browser keeps what it is given. If not, a visit lasts as long as the page. */
let kept = true
function current(): Visit {
  let stored = visit && JSON.stringify(visit)
  // Nothing there means it was cleared, and what was cleared does not come back.
  if (kept) {
    try {
      stored = localStorage.getItem(KEY)
    } catch {
      kept = false
    }
  }
  visit = visitOf(stored)
  try {
    if (kept) localStorage.setItem(KEY, JSON.stringify(visit))
  } catch {
    kept = false
  }
  return visit
}

function post(event: string, of = current(), more: Record<string, unknown> = {}): Visit {
  const { visitor, session } = of
  const from = sourceOf(document.referrer)
  const campaign = Object.entries(campaignOf(location.search))
  void fetch('https://us.i.posthog.com/i/v0/e/', {
    method: 'POST',
    // Text, so that the browser need not ask PostHog first. It outlives the page.
    body: JSON.stringify({
      api_key: POSTHOG,
      event,
      distinct_id: visitor,
      uuid: timeId(),
      timestamp: new Date().toISOString(),
      properties: {
        $session_id: session,
        $process_person_profile: false,
        $lib: 'web',
        $current_url: here(),
        $host: location.host,
        $pathname: location.pathname,
        $referrer: from ?? '$direct',
        $referring_domain: from ? new URL(from).hostname : '$direct',
        $timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        ...deviceOf(navigator.userAgent),
        ...Object.fromEntries(campaign.map(([part, value]) => [`utm_${part}`, value])),
        ...more,
      },
    }),
    keepalive: true,
    credentials: 'omit',
  }).catch(() => {})
  return of
}

const layer: unknown[] = []
/** Google reads the arguments object itself, and not a copy of it as an array. */
function gtag(..._: unknown[]): void {
  // biome-ignore lint/complexity/noArguments: see above
  layer.push(arguments)
}

function startGoogle(): void {
  Object.assign(window, { dataLayer: layer })
  gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  })
  const { source, medium, campaign, content } = campaignOf(location.search)
  // Set for every event, before the tag reads the address itself with all that follows `?`.
  gtag('set', {
    page_location: here(),
    page_referrer: sourceOf(document.referrer) ?? '',
    ...(source && { campaign_source: source }),
    ...(medium && { campaign_medium: medium }),
    ...(campaign && { campaign_name: campaign }),
    ...(content && { campaign_content: content }),
  })
  gtag('js', new Date())
  gtag('config', GOOGLE, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    cookie_flags: 'SameSite=Lax;Secure',
  })
  // About 150 KB, so it waits until the page has settled.
  const load = () =>
    quietly(() => {
      const script = document.createElement('script')
      script.async = true
      script.src = `https://www.googletagmanager.com/gtag/js?id=${GOOGLE}`
      document.head.append(script)
    })
  const settled = () => {
    try {
      requestIdleCallback(load, { timeout: 3_000 })
    } catch {
      // Older Safari has none.
      setTimeout(load, 1_000)
    }
  }
  if (document.readyState === 'complete') settled()
  else addEventListener('load', settled, { once: true })
}

export function count(event: Event): void {
  if (!measured) return
  quietly(() => {
    post(event)
  })
  quietly(() => gtag('event', NAMES[event]))
}

if (measured) {
  quietly(() => {
    let since = Date.now()
    let seen = post('$pageview')
    // Going back can bring the page as it was left, which is another look at it.
    addEventListener('pageshow', (shown) => {
      if (!shown.persisted) return
      since = Date.now()
      quietly(() => {
        seen = post('$pageview')
      })
    })
    // It ends the look it began with, however long ago: another tab may be on a newer visit.
    addEventListener('pagehide', () =>
      quietly(() => {
        post('$pageleave', seen, {
          $prev_pageview_pathname: location.pathname,
          $prev_pageview_duration: (Date.now() - since) / 1000,
        })
      }),
    )
  })
  quietly(startGoogle)
}
