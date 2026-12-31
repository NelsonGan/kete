import Constants from 'expo-constants'
import { PostHog, type PostHogOptions } from 'posthog-react-native'
import { setSink } from './analytics'
import { env } from './env'
import { setErrorReporter } from './errors'

type Captured = NonNullable<
  Parameters<Extract<PostHogOptions['before_send'], (...args: never[]) => unknown>>[0]
>

/** The SDK's own events that are wanted. Anything else it thinks of is dropped. */
const OWN = new Set(['$identify', '$exception'])
const WINDOW = 5 * 60_000
const recent = new Map<string, number>()

/** A failing render can throw the same thing a hundred times a minute. Once in a while will do. */
function worthSending(key: string, now = Date.now()): boolean {
  for (const [seen, at] of recent) if (now - at >= WINDOW) recent.delete(seen)
  if (recent.has(key) || recent.size >= 25) return false
  recent.set(key, now)
  return true
}

function filter(event: Captured | null): Captured | null {
  if (!event || (event.event.startsWith('$') && !OWN.has(event.event))) return null
  if (event.event !== '$exception') return event
  const [first] =
    (event.properties as { $exception_list?: { type?: string; value?: string }[] })
      ?.$exception_list ?? []
  return worthSending(`${first?.type}:${first?.value}`.slice(0, 300)) ? event : null
}

/**
 * Kete's one PostHog client: the events in `analytics.ts`, and errors. PostHog bills
 * by the event, so everything it would send by itself is off, and nothing is
 * recorded. Not in development, unless EXPO_PUBLIC_POSTHOG_DEV is 1.
 */
export function startPostHog(): void {
  if (!env.postHogKey || (__DEV__ && process.env.EXPO_PUBLIC_POSTHOG_DEV !== '1')) return
  try {
    const variant = __DEV__ ? 'development' : Constants.expoConfig?.extra?.appVariant
    const own = { app_variant: String(variant ?? 'production') }
    const client = new PostHog(env.postHogKey, {
      host: 'https://us.i.posthog.com',
      personProfiles: 'identified_only',
      captureAppLifecycleEvents: false,
      enableSessionReplay: false,
      rageClickConfig: { enabled: false },
      errorTracking: {
        autocapture: {
          uncaughtExceptions: true,
          unhandledRejections: true,
          console: false,
          nativeCrashes: true,
          androidNdkCrashes: true,
        },
      },
      before_send: filter,
      preloadFeatureFlags: false,
      disableSurveys: true,
      // Or PostHog adds a town, postcode and coordinates worked out from the network address.
      disableGeoip: true,
      flushInterval: 30_000,
    })
    void client.register(own)
    setSink({
      track: (event, properties) =>
        client.capture(event, properties as Parameters<PostHog['capture']>[1]),
      identify: (userId) => client.identify(userId),
      forget: () => {
        client.reset()
        void client.register(own)
      },
    })
    setErrorReporter((error, context) => client.captureException(error, context))
  } catch (error) {
    if (__DEV__) console.warn('[posthog]', error)
  }
}
