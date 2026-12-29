import { betterAuth } from 'better-auth'
import { bearer, emailOTP } from 'better-auth/plugins'
import { isLanguage, type Language, signInCodeEmail } from './email.ts'
import { csv, type Env, listsEmail } from './env.ts'
import { SESSION_REFRESH_SECONDS, SESSION_SECONDS } from './session.ts'

/**
 * Better Auth on D1, set up as in Money2Time. No passwords and no cookies:
 *
 * - Apple and Google sign in natively and post an ID token, checked here
 *   against their keys and the audiences below.
 * - Email gets a six-digit code.
 *
 * Every sign-in answers with a session token the app keeps in the secure store.
 * One verified address is one account, however it signed in.
 */
const CODE_MINUTES = 10

/**
 * Requests whose code was handed to the mailer. Better Auth answers 200 even
 * when it was not.
 */
export const mailed = new WeakSet<Request>()

let cached: { env: Env; auth: Auth } | null = null

/** One per isolate: `env` is the same object for every request it serves. */
export function getAuth(env: Env): Auth {
  if (cached?.env !== env) cached = { env, auth: create(env) }
  return cached.auth
}

type Auth = ReturnType<typeof create>

function create(env: Env) {
  return betterAuth({
    appName: 'Kete',
    baseURL: env.PUBLIC_URL,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    database: env.DB,
    trustedOrigins: ['kete://'],
    advanced: {
      // The app sends no Origin and no cookies, which is what this protects.
      disableCSRFCheck: true,
      // X-Forwarded-For can be made up. This header cannot.
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
      // test/schema.test.ts runs this check against the migrations instead.
      database: { validateSchema: false },
    },
    session: { expiresIn: SESSION_SECONDS, updateAge: SESSION_REFRESH_SECONDS },
    account: {
      // Joined only when the provider vouches for the address, so an
      // unverified one cannot walk into somebody else's garage.
      accountLinking: { enabled: true, trustedProviders: [] },
    },
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 30,
      customRules: {
        '/email-otp/send-verification-otp': { window: 60, max: 3 },
        '/sign-in/email-otp': { window: 60, max: 10 },
      },
    },
    socialProviders: {
      apple: {
        clientId: csv(env.APPLE_CLIENT_IDS),
        clientSecret: '',
        appBundleIdentifier: env.APPLE_APP_BUNDLE_IDENTIFIER,
        audience: csv(env.APPLE_CLIENT_IDS),
      },
      ...(env.GOOGLE_CLIENT_IDS
        ? { google: { clientId: csv(env.GOOGLE_CLIENT_IDS), clientSecret: '' } }
        : {}),
    },
    plugins: [
      bearer(),
      emailOTP({
        otpLength: 6,
        expiresIn: CODE_MINUTES * 60,
        allowedAttempts: 5,
        storeOTP: 'hashed',
        generateOTP: ({ email }) =>
          isReviewer(env, email) ? (env.REVIEW_CODE as string) : randomCode(),
        async sendVerificationOTP({ email, otp, type }, ctx) {
          const shown = ctx?.request?.headers.get('x-kete-language')
          if (type !== 'sign-in') return
          await mailCode(env, email, otp, shown)
          if (ctx?.request) mailed.add(ctx.request)
        },
      }),
    ],
  })
}

export const isReviewer = (env: Env, email: string): boolean =>
  /^\d{6}$/.test(env.REVIEW_CODE ?? '') && listsEmail(env.REVIEW_ACCOUNTS, email)

function randomCode(): string {
  // Rejection sampling, so no code is likelier than another.
  const buffer = new Uint32Array(1)
  let value = 0
  do {
    crypto.getRandomValues(buffer)
    value = buffer[0] as number
  } while (value >= 4_294_000_000)
  return String(value % 1_000_000).padStart(6, '0')
}

export const canMail = (env: Env): boolean =>
  Boolean((env.EMAIL && env.EMAIL_FROM) || env.LOCAL_DEV === 'true')

/** The language this account chose, or else the one the app is showing, or else English. */
async function languageOf(
  env: Env,
  email: string,
  shown: string | null | undefined,
): Promise<Language> {
  // A mail in the wrong language still signs somebody in. No mail does not.
  const kept = await env.DB.prepare(
    `SELECT s.language FROM user u JOIN user_settings s ON s.user_id = u.id WHERE u.email = ?1`,
  )
    .bind(email.toLowerCase())
    .first<{ language: string | null }>()
    .catch((error: unknown) => {
      console.error('[kete-api] language lookup', error)
      return null
    })
  return [kept?.language, shown].find(isLanguage) ?? 'en'
}

async function mailCode(
  env: Env,
  to: string,
  code: string,
  shown: string | null | undefined,
): Promise<void> {
  if (isReviewer(env, to)) return
  if (env.LOCAL_DEV === 'true') {
    console.log(`[kete-api] sign-in code for ${to}: ${code}`)
    return
  }
  if (!env.EMAIL || !env.EMAIL_FROM) throw new Error('email_not_configured')
  const message = signInCodeEmail(code, CODE_MINUTES, await languageOf(env, to, shown))
  await env.EMAIL.send({ from: { email: env.EMAIL_FROM, name: 'Kete' }, to, ...message })
}
