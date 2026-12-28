/**
 * Where the app talks to. Everything here is public: it ships inside the app.
 *
 * `EXPO_PUBLIC_API_URL` points a development build at `wrangler dev`.
 */
const read = (value: string | undefined): string | null => value?.trim() || null

export const env = {
  apiUrl: (read(process.env.EXPO_PUBLIC_API_URL) ?? 'https://api.kete.my').replace(/\/$/, ''),
  googleIosClientId: read(process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID),
  googleWebClientId: read(process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID),
  /** Kete's PostHog project. Public, like every client key. Unset: nothing is measured. */
  postHogKey: read(process.env.EXPO_PUBLIC_POSTHOG_KEY),
  revenueCatIosKey: read(process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY),
  revenueCatAndroidKey: read(process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY),
}
