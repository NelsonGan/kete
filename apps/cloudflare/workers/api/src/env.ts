export interface Env {
  /** Accounts and everything drivers log. Schema: apps/cloudflare/d1/app. */
  DB: D1Database
  /** Petrol stations, chargers, washes and workshops. Schema: apps/cloudflare/d1/places. */
  /** The same for everybody: places, prices, the forecast. */
  COMMON: D1Database
  /** Receipts and papers, under `g/<garage>/<id>`. Private. */
  MEDIA: R2Bucket
  /** The map of Malaysia, one PMTiles file. */
  TILES?: R2Bucket
  AI?: Ai
  /** Cloudflare Email Service, for sign-in codes. Needs a sending domain. */
  EMAIL?: SendEmail

  AUTH_LIMITER?: RateLimit
  OTP_LIMITER?: RateLimit
  SCAN_LIMITER?: RateLimit
  API_LIMITER?: RateLimit

  /** This Worker's public origin, which invite links are built on. */
  PUBLIC_URL: string
  BETTER_AUTH_SECRET: string
  APPLE_APP_BUNDLE_IDENTIFIER: string
  APPLE_CLIENT_IDS: string
  /** Comma-separated OAuth client ids whose ID tokens are accepted. Empty: Google is off. */
  GOOGLE_CLIENT_IDS?: string
  /** Sign in with Apple key, for revoking tokens when an account is deleted. */
  APPLE_TEAM_ID?: string
  APPLE_KEY_ID?: string
  APPLE_PRIVATE_KEY?: string
  /** Address sign-in codes come from. Empty: email sign-in is off. */
  EMAIL_FROM?: string
  TURNSTILE_SECRET_KEY?: string
  TURNSTILE_ENFORCE?: string
  TURNSTILE_HOSTNAMES?: string

  /**
   * Store reviewers cannot receive a code, so these addresses are never mailed
   * one and sign in with REVIEW_CODE. Both are secrets.
   */
  REVIEW_ACCOUNTS?: string
  REVIEW_CODE?: string

  REVENUECAT_SECRET_KEY?: string
  /** What RevenueCat sends in its webhook's Authorization header. */
  REVENUECAT_WEBHOOK_TOKEN?: string
  REVENUECAT_ENTITLEMENT_ID?: string
  /** Accounts that are Pro without a purchase, comma-separated. A secret. */
  PRO_ACCOUNTS?: string

  /** With a key, photos are read by OPENROUTER_MODEL first; without one, by Workers AI. */
  OPENROUTER_API_KEY?: string
  OPENROUTER_MODEL?: string
  WORKERS_AI_MODEL: string

  /** `wrangler dev` only: prints sign-in codes instead of mailing them. */
  LOCAL_DEV?: string
}

export const csv = (value: string | undefined): string[] =>
  (value ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)

export const listsEmail = (list: string | undefined, email: string): boolean =>
  csv(list?.toLowerCase()).includes(email.trim().toLowerCase())
