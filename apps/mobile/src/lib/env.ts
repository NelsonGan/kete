/**
 * Where the app talks to. Everything here is public: it ships inside the app.
 *
 * `EXPO_PUBLIC_API_URL` points a development build at `wrangler dev`.
 */
const read = (value: string | undefined): string | null => value?.trim() || null

export const env = {
  /** Set in `.env.local` and the EAS environments. A store build without it is refused. */
  apiUrl: (read(process.env.EXPO_PUBLIC_API_URL) ?? 'https://api.kete.invalid').replace(/\/$/, ''),
  googleIosClientId: read(process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID),
  googleWebClientId: read(process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID),
  revenueCatIosKey: read(process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY),
  revenueCatAndroidKey: read(process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY),
  /** Set once Kete has its PostHog project. Until then nothing is measured. */
  postHogKey: read(process.env.EXPO_PUBLIC_POSTHOG_KEY),
  turnstileSiteKey: read(process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY),
}
